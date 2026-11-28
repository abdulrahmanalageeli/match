"""Extract named XCTest evidence, including observations from any failed comparison."""
import json
from pathlib import Path
import shutil
import sys

mode, output, exports = sys.argv[1:]
output, exports = Path(output), Path(exports)


def attachments(node):
    if isinstance(node, dict):
        if "exportedFileName" in node:
            yield node
        for child in node.values():
            yield from attachments(child)
    elif isinstance(node, list):
        for child in node:
            yield from attachments(child)


manifest = json.loads((exports / "manifest.json").read_text())
states = ("initial", "keyboard", "after-drag", "incoming", "reopened", "sent", "observations", "failure-tree", "failure")
for item in attachments(manifest):
    path = exports / item["exportedFileName"]
    label = item.get("suggestedHumanReadableName", "").lower()
    for state in states:
        name = f"{mode}-{state}"
        if label.startswith(name) and path.is_file():
            suffix = {"observations": ".json", "failure-tree": ".txt"}.get(state, ".png")
            shutil.copyfile(path, output / (name + suffix))
            break
