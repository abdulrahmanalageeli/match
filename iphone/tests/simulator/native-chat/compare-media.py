"""Make labeled 1x excerpts from the simulator evidence. Requires Pillow and ffmpeg on PATH."""
import argparse
import json
import os
from pathlib import Path
import subprocess
import tempfile

from PIL import Image, ImageChops, ImageDraw, ImageFont, ImageOps, ImageStat


MODES = ("current", "native")
TITLES = ("Current chat", "Native prototype")
PAPER = "#FAF7F7"
INK = "#451528"
MUTED = "#65565D"


def font(size, bold=False):
    system = Path(os.environ.get("WINDIR", "C:/Windows")) / "Fonts"
    choices = [
        system / ("segoeuib.ttf" if bold else "segoeui.ttf"),
        "/System/Library/Fonts/Supplemental/Arial Bold.ttf" if bold else "/System/Library/Fonts/Supplemental/Arial.ttf",
        "DejaVuSans-Bold.ttf" if bold else "DejaVuSans.ttf",
    ]
    for file in choices:
        try:
            return ImageFont.truetype(str(file), size)
        except OSError:
            continue
    return ImageFont.load_default()


def header(column_width, chapter):
    gap = round(column_width / 36)
    canvas = Image.new("RGB", (2 * column_width + gap, round(column_width * 0.16)), PAPER)
    draw = ImageDraw.Draw(canvas)
    for i, title in enumerate(TITLES):
        x = i * (column_width + gap) + round(column_width * 0.033)
        draw.text((x, round(column_width * 0.009)), title, font=font(round(column_width * 0.055), True), fill=INK)
        draw.text((x, round(column_width * 0.083)), chapter, font=font(round(column_width * 0.035)), fill=MUTED)
    return canvas, gap


def export_keyboard_still(directory):
    with Image.open(directory / "current-keyboard.png") as left, Image.open(directory / "native-keyboard.png") as right:
        screens = [ImageOps.exif_transpose(image).convert("RGB") for image in (left, right)]
    width, height = screens[0].size
    if screens[1].size != (width, height):
        raise ValueError("Compare captures from the same simulator size")
    labels, gap = header(width, "Reply and keyboard")
    canvas = Image.new("RGB", (labels.width, labels.height + height), PAPER)
    canvas.paste(labels, (0, 0))
    for i, screen in enumerate(screens):
        canvas.paste(screen, (i * (width + gap), labels.height))
    canvas.save(directory / "keyboard-comparison.png")


def calibrate(directory, mode, temp):
    # simctl's "Recording started" and its first encoded video frame can be several seconds
    # apart. Locate real XCTest screenshots in the recording before computing the movie cut.
    marks = json.loads((directory / f"{mode}-observations.json").read_text(encoding="utf-8"))["marks"]
    raw = directory / f"{mode}-screen.mov"
    # WKWebView can finish loading its media only a few frames before the user's long press.
    fps, size = 30, (64, 140)
    stream = subprocess.check_output(["ffmpeg", "-hide_banner", "-loglevel", "error", "-i", str(raw),
                                      "-vf", f"fps={fps},scale={size[0]}:{size[1]}:flags=area",
                                      "-an", "-f", "rawvideo", "-pix_fmt", "gray", "pipe:1"])
    stride = size[0] * size[1]
    frames = [Image.frombytes("L", size, stream[i:i+stride]) for i in range(0, len(stream), stride)]
    fallback = {"initial": "start", "keyboard": "keyboardDrag", "after-drag": "read",
                "incoming": "return", "reopened": "send", "sent": "end"}
    anchors = []
    for stage, default in fallback.items():
        source = directory / f"{mode}-{stage}.png"
        timestamp = marks.get(f"capture_{stage}", marks.get(default))
        if timestamp is None or not source.is_file():
            continue
        with Image.open(source) as shot:
            thumb = ImageOps.exif_transpose(shot).convert("L").resize(size, Image.Resampling.BOX)
        errors = [ImageStat.Stat(ImageChops.difference(thumb, v)).mean[0] for v in frames]
        anchors.append((stage, round((timestamp - marks["start"]) * fps), errors))
    if len(anchors) < 3 or anchors[0][0] != "initial":
        raise ValueError(f"Need initial and at least two more XCTest screenshots for {mode}")
    last_index = len(frames) - 1
    limit = last_index - max(a[1] for a in anchors) + fps
    if limit < 0:
        raise ValueError(f"{mode} recording is shorter than its recorded interactions")
    def near(errors, index):
        tolerance = round(fps * 0.4)
        return min(errors[max(0, index-tolerance):min(index+tolerance+1, last_index+1)] or [255])
    def score(origin):
        return sum(near(errors, origin + relative) for _, relative, errors in anchors)
    origin = min(range(limit+1), key=score)
    verified = {}
    for stage, relative, errors in anchors:
        prediction = origin + relative
        candidates = range(max(0, prediction-5*fps), min(last_index, prediction+5*fps)+1)
        if not candidates:
            raise ValueError(f"{mode} recording does not contain {stage}")
        best = min(candidates, key=lambda n: errors[n] + abs(n-prediction) * 0.07)
        verified[stage] = {"time": best / fps, "mean_pixel_error": round(errors[best], 2)}
    # A mean difference of 12 across 8-bit pixels allows H.264 but rejects unrelated screens.
    if any(verified[stage]["mean_pixel_error"] > 12 for stage in ("initial", "keyboard", "incoming")):
        raise ValueError(f"{mode} screenshots could not be matched reliably to recording: {verified}")
    start = verified["initial"]["time"]
    last_stage = anchors[-1][0]
    last_mark = marks.get(f"capture_{last_stage}", marks.get(fallback[last_stage], marks["end"]))
    end = min(len(frames) / fps, verified[last_stage]["time"] + marks["end"] - last_mark + 0.45)
    calibrated = temp / f"{mode}-calibrated.mp4"
    # The simulator MOV has a variable frame rate and its seek index can land on an earlier UI.
    # Trim decoded frames by presentation time. A constant output frame rate also keeps later seeks exact.
    subprocess.run(["ffmpeg", "-hide_banner", "-loglevel", "error", "-y", "-i", str(raw),
                    "-vf", f"fps=30,trim=start={start:.3f}:end={end:.3f},setpts=PTS-STARTPTS",
                    "-an", "-c:v", "libx264", "-pix_fmt", "yuv420p", "-preset", "veryfast",
                    "-crf", "18", "-movflags", "+faststart", str(calibrated)], check=True)
    os.replace(calibrated, directory / f"{mode}.mp4")
    result = {"raw_start": start, "raw_end": end, "shots": verified}
    (directory / f"{mode}-media-alignment.json").write_text(json.dumps(result, indent=2), encoding="utf-8")

    def aligned(mark, stage):
        timestamp = marks.get(f"capture_{stage}", marks.get(fallback[stage], marks["end"]))
        return verified[stage]["time"] - start + marks[mark] - timestamp
    timeline = {"compose": aligned("compose", "initial"), "keyboardDrag": aligned("keyboardDrag", "keyboard"),
                "read": aligned("read", "after-drag"), "incomingTap": aligned("incomingTap", "incoming"),
                "return": aligned("return", "incoming")}
    timeline["reopened"] = verified["reopened"]["time"] - start + 0.5
    return timeline


def export_motion(directory, temp):
    timelines = [calibrate(directory, mode, temp) for mode in MODES]
    width = 432
    clips = []
    # Align both actual interactions at natural chapter boundaries. Never speed up, loop or freeze.
    for index, (chapter, enter, leave, lead, limit) in enumerate([
        ("Quote a message", "compose", "keyboardDrag", 0.15, 5.5),
        ("Keyboard drag", "keyboardDrag", "read", 0.45, 8.5),
        ("Incoming message while reading", "incomingTap", "return", 0.85, 4.5),
        ("Leave and reopen the conversation", "return", "reopened", 0.2, 8.0),
    ]):
        offsets = [max(0, t[enter] - lead) for t in timelines]
        available = [t[leave] - offset for t, offset in zip(timelines, offsets)]
        duration = min(limit, *available)
        if duration < 0.5:
            raise ValueError(f"Insufficient real footage around {enter}")
        labels, gap = header(width, chapter)
        label_path = temp / f"labels-{index}.png"
        labels.save(label_path)
        command = ["ffmpeg", "-hide_banner", "-loglevel", "error", "-y"]
        for mode, offset in zip(MODES, offsets):
            command.extend(["-ss", f"{offset:.3f}", "-i", str(directory / f"{mode}.mp4")])
        command.extend(["-loop", "1", "-framerate", "30", "-i", str(label_path)])
        graph = (
            f"[0:v]fps=30,scale={width}:-2:flags=lanczos,setsar=1,pad=iw+{gap}:ih:0:0:color=0xFAF7F7[a];"
            f"[1:v]fps=30,scale={width}:-2:flags=lanczos,setsar=1[b];"
            "[a][b]hstack=shortest=1[phones];"
            "[2:v][phones]vstack=shortest=1,pad=ceil(iw/2)*2:ceil(ih/2)*2:0:0:color=0xFAF7F7,format=yuv420p[v]"
        )
        clip = temp / f"chapter-{index}.mp4"
        command.extend(["-filter_complex", graph, "-map", "[v]", "-t", f"{duration:.3f}",
                        "-an", "-c:v", "libx264", "-crf", "17", "-preset", "fast", str(clip)])
        subprocess.run(command, check=True)
        clips.append(clip)
    listing = temp / "chapters.txt"
    listing.write_text("".join(f"file '{p.name}'\n" for p in clips), encoding="ascii")
    subprocess.run(["ffmpeg", "-hide_banner", "-loglevel", "error", "-y", "-f", "concat", "-safe", "1",
                    "-i", listing.name, "-c", "copy", "-movflags", "+faststart", str(directory / "chat-comparison-1x.mp4")],
                   cwd=temp, check=True)


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("evidence", type=Path, help="Directory containing recordings, observations, and screenshots for both modes")
    directory = parser.parse_args().evidence.resolve()
    export_keyboard_still(directory)
    with tempfile.TemporaryDirectory(dir=directory) as scratch:
        export_motion(directory, Path(scratch))
