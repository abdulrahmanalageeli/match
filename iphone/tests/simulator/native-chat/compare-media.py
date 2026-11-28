"""Make labeled 1x excerpts from the simulator evidence. Requires Pillow and ffmpeg on PATH."""
import argparse
import json
import os
from pathlib import Path
import subprocess
import tempfile

from PIL import Image, ImageDraw, ImageFont, ImageOps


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


def export_motion(directory, temp):
    marks = [json.loads((directory / f"{mode}-observations.json").read_text(encoding="utf-8"))["marks"] for mode in MODES]
    width = 432
    clips = []
    # First pair begins just before the interactive drag and the second just before the peer event.
    # Real-time source only. Never speed up, loop, or freeze the shorter interaction.
    for index, (chapter, enter, leave, lead, limit) in enumerate([
        ("Keyboard drag", "keyboardDrag", "read", 0.45, 13.0),
        ("Incoming message while reading", "incomingTap", "return", 0.85, 5.5),
    ]):
        offsets = [max(0, m[enter] - m["start"] + 0.4 - lead) for m in marks]
        available = [m[leave] - m["start"] + 0.4 - offset for m, offset in zip(marks, offsets)]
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
    with tempfile.TemporaryDirectory() as scratch:
        export_motion(directory, Path(scratch))
