"""Verify rendered flowchart geometry, semantics and failure modes through public entry points."""
import argparse
import copy
import json
from pathlib import Path
import re
import struct
import subprocess
import tempfile
import xml.etree.ElementTree as ET

ROOT = Path(__file__).resolve().parents[1]
SOURCE = ROOT / "examples/stream-buffer.json"
SVG = "{http://www.w3.org/2000/svg}"
TRANSLATE = re.compile(r"translate\(([-\d.]+) ([-\d.]+)\)")
POINT = re.compile(r"[ML]([-\d.]+) ([-\d.]+)")


def coordinates(element):
    match = TRANSLATE.fullmatch(element.get("transform", ""))
    return tuple(map(float, match.groups())) if match else (0, 0)


def content(element):
    return " ".join("".join(part.itertext()).strip() for part in element.findall(".//" + SVG + "tspan"))


def near_boundary(x, y, box):
    left, top, right, bottom, kind = box
    if kind == "decision":
        dx = abs(x - (left + right) / 2) / ((right - left) / 2)
        dy = abs(y - (top + bottom) / 2) / ((bottom - top) / 2)
        return abs(dx + dy - 1) <= 0.025
    return ((top - 1 <= y <= bottom + 1 and min(abs(x - left), abs(x - right)) <= 1)
            or (left - 1 <= x <= right + 1 and min(abs(y - top), abs(y - bottom)) <= 1))


def crosses(a, b, box, inset=2):
    l, t, r, d, *_ = box
    if abs(a[0] - b[0]) < 0.04:
        return l + inset < a[0] < r - inset and max(a[1], b[1]) > t + inset and min(a[1], b[1]) < d - inset
    if abs(a[1] - b[1]) < 0.04:
        return t + inset < a[1] < d - inset and max(a[0], b[0]) > l + inset and min(a[0], b[0]) < r - inset
    raise AssertionError(f"non-orthogonal segment: {a}, {b}")


def render_checks(root, config):
    plot = root.find(".//*[@data-plot='flow']")
    assert plot is not None
    assert all(child.tag in {SVG + name for name in ("title", "desc", "defs", "g")} for child in root), "canvas fill"
    assert all("stroke-dasharray" not in element.attrib for element in root.iter()), "dashed stroke"
    assert all(text in set(plot.iter(SVG + "text")) for text in root.iter(SVG + "text")), "visible header or legend"
    nodes = {element.get("data-node"): element for element in plot if "data-node" in element.attrib}
    routes = {element.get("data-edge"): element for element in plot if "data-edge" in element.attrib}
    labels = {element.get("data-edge-label"): element for element in plot if "data-edge-label" in element.attrib}
    assert len(nodes) == len(config["nodes"]) and len(routes) == len(config["edges"])
    bounds = {}
    for node in config["nodes"]:
        obj = nodes[node["id"]]
        x, y = coordinates(obj)
        kind = node["type"]
        assert obj.get("data-type") == kind
        parts = obj.findall(SVG + "text")
        assert content(parts[0]) == node["label"]
        if "detail" in node:
            assert (content(parts[1]) == node["detail"]), node
        if kind == "decision":
            polygon = obj.find(SVG + "polygon")
            points = [tuple(map(float, pair.split(","))) for pair in polygon.get("points").split()]
            assert len(points) == 4
            assert (points[0][1] == points[3][0] == 0)
            width = max(p[0] for p in points)
            height = max(p[1] for p in points)
        else:
            rect = obj.find(SVG + "rect")
            width, height = map(float, (rect.get("width"), rect.get("height")))
        bounds[node["id"]] = x, y, x + width, y + height, kind
        assert min(x, y) >= 0
    low = min(int(obj.get("font-size")) for obj in plot.iter(SVG + "text"))
    assert low * 720 / int(root.get("width")) >= 12, "plot labels at 720px"
    label_boxes = {}
    for edge_id, label in labels.items():
        assert len(label) == 1 and label[0].tag == SVG + "text", "edge labels must be plain text"
        text = label[0]
        size = float(text.get("font-size"))
        x, y = float(text.get("x")), float(text.get("y"))
        lines = [span.text or "" for span in text]
        width = max(sum(1 if ord(c) > 127 else 0.62 for c in line) for line in lines) * size
        label_boxes[edge_id] = x - width / 2, y - size * .8, x + width / 2, y + size * .25 + (size + 5) * (len(lines) - 1)

    for i, edge in enumerate(config["edges"]):
        id_ = f"edge-{i}"
        route = routes[id_]
        assert (route.get("data-from"), route.get("data-to")) == (edge["from"], edge["to"])
        assert route.get("data-type") == edge.get("type", "normal")
        if "label" in edge:
            assert content(labels[id_]) == edge["label"]
        else:
            assert id_ not in labels
        marked, starts = [], []
        for path in route.findall(SVG + "path"):
            points = [tuple(map(float, pair)) for pair in POINT.findall(path.get("d"))]
            starts.append(points[0])
            if "marker-end" in path.attrib:
                marked.append(points[-1])
            for a, b in zip(points, points[1:]):
                for name, box in bounds.items():
                    if name not in (edge["from"], edge["to"]):
                        assert not crosses(a, b, box), (edge, name)
                for label_id, box in label_boxes.items():
                    assert not crosses(a, b, box), (edge, label_id)
        assert any(near_boundary(*p, bounds[edge["from"]]) for p in starts), edge
        assert len(marked) == 1 and near_boundary(*marked[0], bounds[edge["to"]]), edge

    for element in root.iter():
        for prop in ("fill", "stroke"):
            paint = element.get(prop, "")
            if re.fullmatch(r"#[\da-fA-F]{6}", paint):
                red, green, blue = [int(paint[i : i + 2], 16) for i in (1, 3, 5)]
                assert red == green == blue
            else:
                assert paint in ("", "white", "black", "none"), paint
    return low, len(nodes), len(routes), len(labels)


def inspect(file, config):
    root = ET.parse(file).getroot()
    low, nodes, routes, labels = render_checks(root, config)
    png = file.with_suffix(".png").read_bytes()
    assert png[:8] == bytes.fromhex("89504e470d0a1a0a") and png[12:16] == b"IHDR"
    assert struct.unpack(">II", png[16:24]) == (int(root.get("width")) * 2, int(root.get("height")) * 2)
    assert len(png) > 4000
    width = int(root.get("width"))
    print(f"{nodes} nodes, {routes} edges, {labels} branch labels, canvas {width}x{root.get('height')}; {low * 720 / width:.1f}px minimum plot text at 720px")
    return root


def exercise(config, rendered):
    def cli(*args):
        return subprocess.run(["node", str(ROOT / "bin/doc-diagrams.mjs"), *map(str, args)],
                              capture_output=True, encoding="utf-8", errors="replace", timeout=20)

    with tempfile.TemporaryDirectory() as directory:
        root = Path(directory)
        source = root / "edit.json"
        out = root / "images"
        changed = copy.deepcopy(config)
        changed["theme"] = "mono"
        changed.pop("title", None)
        changed.pop("subtitle", None)
        changed["nodes"][0]["label"] = "开始事务"
        changed["edges"][2]["label"] = "允许握手"
        source.write_text(json.dumps(changed, ensure_ascii=False), encoding="utf-8")
        result = cli("flowchart", source, "--out", out)
        assert result.returncode == 0, result.stderr
        inspect(out / "flowchart.svg", changed)
        assert rendered.findtext(".//*[@id='figure-title']", namespaces={}) == config["title"]
        changed["edges"][2]["to"] = "absent"
        source.write_text(json.dumps(changed), encoding="utf-8")
        result = cli("flowchart", source, "--out", root / "invalid-port")
        assert result.returncode != 0 and "/edges/2/to" in result.stderr
        assert not (root / "invalid-port").exists()
        changed["edges"][2]["to"] = "pop"
        changed["edges"][2].pop("label")
        source.write_text(json.dumps(changed), encoding="utf-8")
        result = cli("flowchart", source, "--out", root / "invalid-branch")
        assert result.returncode != 0 and "distinctly labelled branches" in result.stderr
        assert not (root / "invalid-branch").exists()
        changed["edges"][2]["label"] = "Ready"
        changed["theme"] = "light"
        source.write_text(json.dumps(changed), encoding="utf-8")
        result = cli("flowchart", source, "--check")
        assert result.returncode != 0 and "/theme" in result.stderr

        bad_svg = copy.deepcopy(rendered)
        path = bad_svg.find(".//*[@data-edge='edge-0']/" + SVG + "path")
        points = POINT.findall(path.get("d"))
        path.set("d", "M" + "L".join(" ".join(point) for point in reversed(points)))
        try:
            render_checks(bad_svg, config)
        except AssertionError:
            pass
        else:
            raise AssertionError("oracle accepted a flipped arrow")
        ink = copy.deepcopy(rendered)
        ink.find(".//*[@data-node='check']/" + SVG + "polygon").set("fill", "#FF0000")
        try:
            render_checks(ink, config)
        except AssertionError:
            pass
        else:
            raise AssertionError("oracle accepted a colored shape")
        decoration = copy.deepcopy(rendered)
        ET.SubElement(decoration, SVG + "text").text = "Unwanted title"
        try:
            render_checks(decoration, config)
        except AssertionError:
            pass
        else:
            raise AssertionError("oracle accepted a visible heading outside the chart")
        bordered = copy.deepcopy(rendered)
        ET.SubElement(bordered.find(".//*[@data-edge-label]"), SVG + "rect")
        try:
            render_checks(bordered, config)
        except AssertionError:
            pass
        else:
            raise AssertionError("oracle accepted a label frame")
    print("Verified Chinese configuration edits and monochrome export; rejected bad target, missing branches, color themes, colored shapes and flipped arrows.")


if __name__ == "__main__":
    p = argparse.ArgumentParser()
    p.add_argument("svg", type=Path)
    p.add_argument("--exercise", action="store_true")
    args = p.parse_args()
    config = json.loads(SOURCE.read_text(encoding="utf-8"))
    root = inspect(args.svg, config)
    if args.exercise:
        exercise(config, root)
