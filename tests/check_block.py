"""Test the block-diagram command against independently inspected SVG and PNG output."""
import copy
from itertools import combinations
import json
import math
from pathlib import Path
import re
import struct
import subprocess
import tempfile
import xml.etree.ElementTree as ET

from check_flow import crosses

ROOT = Path(__file__).resolve().parents[1]
SVG = "{http://www.w3.org/2000/svg}"
POINT = re.compile(r"[ML](-?[\d.]+) (-?[\d.]+)")


def invoke(source, *options, success=True, command="block-diagram"):
    result = subprocess.run(
        ["node", str(ROOT / "bin/doc-diagrams.mjs"), command, str(source), *map(str, options)],
        encoding="utf-8", capture_output=True, timeout=35,
    )
    assert (result.returncode == 0) == success, (result.stdout, result.stderr)
    return result


def box(element):
    x, y, w, h = (float(element.get(k)) for k in ("x", "y", "width", "height"))
    return x, y, x + w, y + h


def boundary(p, rect):
    x, y = p
    l, t, r, b = rect
    epsilon = 0.03
    return (
        l-epsilon <= x <= r+epsilon and min(abs(y-t), abs(y-b)) <= epsilon
        or t-epsilon <= y <= b+epsilon and min(abs(x-l), abs(x-r)) <= epsilon
    )


def near(a,b):
    return max(abs(a[i]-b[i]) for i in (0,1)) <= 0.03


def inspect(out, config, *, removed=()):
    root = ET.parse(out / "block-diagram.svg").getroot()
    png = (out / "block-diagram.png").read_bytes()
    assert png[:8] == b"\x89PNG\r\n\x1a\n"
    assert struct.unpack(">II", png[16:24]) == tuple(int(root.get(k))*2 for k in ("width","height"))
    assert not list(root.iter(SVG+"title"))
    legend = root.find(".//*[@data-legend='top-left']")
    show_legend = config.get("legend",config.get("theme")=="rtl" and config.get("lineStyle")!="print")
    plot = root.find(".//*[@data-plot='block-diagram']")
    top = float(re.search(r"translate\([\d.]+ ([\d.]+)\)", plot.get("transform"))[1])
    if legend is not None:
        assert all(float(t.get("y")) < top for t in legend.iter(SVG+"text"))
    swatches = {
        e.get("data-bus-type"): (e.find(SVG+"path").get("stroke"), "".join(e.find(SVG+"text").itertext()))
        for e in ([] if legend is None else legend)
    }
    groups = {e.get("data-module"): box(e) for e in plot.iter(SVG+"rect") if e.get("data-module")}
    anchors = plot.findall(".//*[@data-port]")
    ports = {e.get("data-port"): (float(e.get("data-x")),float(e.get("data-y"))) for e in anchors}
    ancestry, redirects = {}, {}
    module_ports, compound = {}, set()
    def visit(modules, parents=(), folded=None):
        for module in modules:
            id_ = module["id"]
            if folded:
                redirects[id_] = folded
            else:
                assert id_ in groups
                ancestry[id_] = parents
                module_ports.update((id_+":"+p["id"],p["side"]) for p in module.get("ports", []))
                if module.get("modules"):
                    compound.add(id_)
                if parents:
                    l,t,r,b = groups[parents[-1]]
                    L,T,R,B = groups[id_]
                    assert l < L < R < r and t < T < B < b
            visit(module.get("modules", []), (*parents, id_), folded or (id_ if module.get("collapsed") else None))
    visit(config["modules"])
    assert set(groups) == set(ancestry)
    setting = config.get("boundaryMarkers",False)
    shape = setting.get("shape") if isinstance(setting,dict) else "square"
    tags = {"square":"rect","circle":"circle","diamond":"polygon","polygon":"polygon"}
    for item in anchors:
        key = item.get("data-port")
        module = key.split(":")[0]
        x,y = ports[key]
        left,top,right,bottom = groups[module]
        side_coord = {"north":(y,top),"east":(x,right),"south":(y,bottom),"west":(x,left)}
        assert math.isclose(*side_coord[module_ports[key]],abs_tol=0.03)
        assert boundary((x,y),groups[module])
        assert [child.tag for child in item] == ([SVG+tags[shape]] if setting and module in compound else [])
    expected = {e["id"]: e for e in config["connections"] if e["id"] not in removed}
    expected_types = {e["type"] for e in expected.values()} if show_legend else set()
    assert set(swatches) == expected_types
    assert (legend is not None) == bool(expected_types)
    assert not plot.findall(".//*[@data-print-key]")
    assert len({pair[0] for pair in swatches.values()}) == len(swatches)
    for entry in config["busTypes"]:
        if entry["id"] in swatches:
            assert swatches[entry["id"]][1].replace(" ", "") == entry["name"].replace(" ", "")
    routes = {}
    for line in plot.findall(".//*[@data-connection]"):
        id_ = line.get("data-connection")
        routes.setdefault(id_, []).append(line)
        expected_color = swatches[expected[id_]["type"]][0] if show_legend else config.get("lineColor","#334155").upper()
        assert line.get("stroke") == expected_color
        for attribute in ("marker-start","marker-end"):
            marker = line.get(attribute)
            if marker:
                head = root.find(f".//*[@id='{marker[5:-1]}']/{SVG}path")
                assert (head.get("stroke") if head.get("fill") == "none" else head.get("fill")) == expected_color
    assert set(routes) == set(expected)
    for id_, input_ in expected.items():
        allowed = set()
        ends = []
        for direction in ("from","to"):
            endpoint = input_[direction]
            node = endpoint.split(":")[0]
            display = redirects.get(node,node)
            allowed.update((display,*ancestry[display]))
            ends.append((ports.get(endpoint),groups[display]))
        fragments = [[tuple(map(float,p)) for p in POINT.findall(line.get("d"))] for line in routes[id_]]
        assert any(near(f[0],ends[0][0]) if ends[0][0] else boundary(f[0],ends[0][1]) for f in fragments), id_
        assert any(near(f[-1],ends[1][0]) if ends[1][0] else boundary(f[-1],ends[1][1]) for f in fragments), id_
        for fragment in fragments:
            for a,b in zip(fragment,fragment[1:]):
                assert abs(a[0]-b[0]) < 0.04 or abs(a[1]-b[1]) < 0.04, (id_,a,b)
                for node, bounds in groups.items():
                    if node not in allowed:
                        assert not crosses(a,b,bounds), (id_,node)
    mode = config.get("connectionLabels","none" if show_legend else "type" if config.get("theme")=="platform" else "explicit")
    names = {entry["id"]:entry["name"] for entry in config["busTypes"]}
    expected_labels = {} if mode == "none" else {
        item["id"]: item.get("label",names[item["type"]]).replace(" ","")
        for item in expected.values() if item.get("label") or mode == "type"
    }
    labels = {e.get("data-connection-label"):"".join(e.itertext()).replace(" ","")
              for e in plot.findall(".//*[@data-connection-label]")}
    assert labels == expected_labels
    if config.get("theme") == "platform":
        boxes = []
        for group in plot.findall(".//*[@data-connection-label]"):
            text = group.find(SVG+"text")
            x,y = float(text.get("x")),float(text.get("y"))
            lines = ["".join(span.itertext()) for span in text.findall(SVG+"tspan")]
            w = max(sum(14 if ord(char)>127 else 9.5 for char in line) for line in lines)
            bounds = x-w/2,y-12,x+w/2,y+17*(len(lines)-1)+3
            boxes.append(bounds)
            assert bounds[0]>=-16 and bounds[1]>=-16, group.attrib
            for route in plot.findall(".//*[@data-connection]"):
                points = [tuple(map(float,p)) for p in POINT.findall(route.get("d"))]
                assert all(not crosses(a,b,bounds,0) for a,b in zip(points,points[1:])), group.attrib
        for a,b in combinations(boxes,2):
            assert a[2]<=b[0] or b[2]<=a[0] or a[3]<=b[1] or b[3]<=a[1], (a,b)
    return root, swatches


def test():
    subprocess.run(["node",str(ROOT/"tests/check_block_crossings.mjs")],check=True,timeout=8)
    small_path, dense_path = (ROOT / "examples" / f"block-{name}.json" for name in ("rtl","dense"))
    small, dense = (json.loads(p.read_text(encoding="utf-8")) for p in (small_path,dense_path))
    platform_path = ROOT / "examples/block-platform.json"
    platform = json.loads(platform_path.read_text(encoding="utf-8"))
    with tempfile.TemporaryDirectory() as directory:
        base = Path(directory)
        for kind, source, config in [("small",small_path,small),("dense",dense_path,dense),("platform",platform_path,platform)]:
            out = base / kind
            invoke(source, "--check")
            invoke(source, "--out", out)
            root, swatches = inspect(out,config)
            if kind == "dense":
                assert len(swatches) == 13
                assert root.find(".//*[@data-junction='data']") is not None
        def write(value, name):
            path = base / f"{name}.json"
            path.write_text(json.dumps(value, ensure_ascii=False), encoding="utf-8")
            return path
        dense_svg = base/"dense/block-diagram.svg"
        bridge_root = ET.parse(dense_svg).getroot()
        assert any("A" in item.get("d") for item in bridge_root.findall(".//*[@data-connection]"))
        legacy_crossings = {**dense,"visual":{"crossing":"gap"}}
        invoke(write(legacy_crossings,"gap"), "--out", base/"gap")
        gap_root,_ = inspect(base/"gap",legacy_crossings)
        assert all("A" not in item.get("d") for item in gap_root.findall(".//*[@data-connection]"))
        assert gap_root.findall(f".//{SVG}mask/{SVG}circle")
        assert [dot.attrib for dot in bridge_root.findall(".//*[@data-junction]")] == [
            dot.attrib for dot in gap_root.findall(".//*[@data-junction]")]
        assert (base/"dense/block-diagram.png").read_bytes() != (base/"gap/block-diagram.png").read_bytes()
        figures = {(base/"dense/block-diagram.png").read_bytes(),(base/"gap/block-diagram.png").read_bytes()}
        for mode in ("sharp","square","none"):
            config = {**dense,"visual":{"crossing":mode}}
            invoke(write(config,mode),"--out",base/mode)
            root = ET.parse(base/mode/"block-diagram.svg").getroot()
            assert bool(root.findall(f".//{SVG}mask")) == (mode!="none")
            assert [dot.attrib for dot in root.findall(".//*[@data-junction]")] == [
                dot.attrib for dot in bridge_root.findall(".//*[@data-junction]")]
            figures.add((base/mode/"block-diagram.png").read_bytes())
        assert len(figures)==5
        bad_crossing = {**dense,"visual":{"crossing":"invalid"}}
        assert "/visual/crossing" in invoke(write(bad_crossing,"bad-crossing"),"--check",success=False).stderr
        overridden = {**platform,"legend":True,"connectionLabels":"none"}
        invoke(write(overridden,"override"),"--out",base/"override")
        inspect(base/"override",overridden)
        uniform = {**small,"legend":False,"lineColor":"#405065","lineStyle":"print"}
        invoke(write(uniform,"uniform"),"--out",base/"uniform")
        inspect(base/"uniform",uniform)
        invalid_color = write({**platform,"lineColor":"#F0F0F0"},"low-contrast")
        assert "/lineColor" in invoke(invalid_color,"--check",success=False).stderr
        old = {**small,"kind":"dut"}
        old.pop("theme")
        old["connections"] = [dict(item) for item in old["connections"]]
        old["connections"][1]["label"] = "旧配置"
        old_source = write(old,"old")
        invoke(old_source,"--out",base/"legacy",command="dut")
        root = ET.parse(base/"legacy/dut.svg").getroot()
        assert "旧配置" in "".join(root.find(".//*[@data-connection-label='ingress_request']").itertext())
        assert (base/"legacy/dut.png").is_file()
        invoke(old_source,"--out",base/"migrated")
        inspect(base/"migrated",old)
        default_routes = [e.attrib for e in ET.parse(base/"small"/"block-diagram.svg").getroot().findall(".//*[@data-connection]")]
        for name,setting in [
            ("disabled",False),("square",True),("circle",{"shape":"circle"}),
            ("diamond",{"shape":"diamond"}),
            ("custom",{"shape":"polygon","points":[[0,-1],[1,0.65],[-1,0.65]]})
        ]:
            cfg = {**small,"boundaryMarkers":setting}
            invoke(write(cfg,name),"--out",base/name)
            r,_ = inspect(base/name,cfg)
            assert [e.attrib for e in r.findall(".//*[@data-connection]")] == default_routes
            same_png = (base/name/"block-diagram.png").read_bytes() == (base/"small"/"block-diagram.png").read_bytes()
            assert same_png == (not setting)

        base_dense = base/"dense"/"block-diagram.svg"
        def colors(file):
            return {e.get("data-bus-type"):e.find(SVG+"path").get("stroke") for e in ET.parse(file).getroot().findall(".//*[@data-bus-type]")}
        reordered = {**dense,"busTypes":list(reversed(dense["busTypes"]))}
        invoke(write(reordered,"reordered"),"--out",base/"reordered","--format","svg")
        assert colors(base_dense) == colors(base/"reordered"/"block-diagram.svg")
        seeded = {"colorSeed":23,**dense}
        seeded["busTypes"] = [dict(item) for item in dense["busTypes"]]
        seeded["busTypes"][0]["color"] = "#0B7468"
        invoke(write(seeded,"seeded"),"--out",base/"seeded")
        _,colored = inspect(base/"seeded",seeded)
        assert colored[seeded["busTypes"][0]["id"]][0] == "#0B7468"
        invoke(write({**seeded,"colorSeed":24},"new-seed"),"--out",base/"new-seed","--format","svg")
        assert colors(base/"new-seed"/"block-diagram.svg") != colors(base/"seeded"/"block-diagram.svg")
        assert colors(base/"new-seed"/"block-diagram.svg")[seeded["busTypes"][0]["id"]] == "#0B7468"
        for name,setting,location in [
            ("invalid-shape",{"shape":"ellipse"},"/boundaryMarkers"),
            ("flat-polygon",{"shape":"polygon","points":[[-1,0],[0,0],[1,0]]},"/boundaryMarkers/points"),
        ]:
            cfg = {**small,"boundaryMarkers":setting}
            error = invoke(write(cfg,name),"--check",success=False).stderr
            assert location in error
        print_config = copy.deepcopy(dense)
        print_config["lineStyle"] = "print"
        invoke(write(print_config,"print"), "--out", base/"print")
        inspect(base/"print",print_config)

        folded = copy.deepcopy(dense)
        for group in folded["modules"][1]["modules"][:2]:
            group["collapsed"] = True
        removed = {
            "ingress_in","packet_metadata","admitted_packets","ingress_payload_out","ingress_metadata_out",
            "classify_metadata","processing_payload","processing_header","priority_update","queue_packet",
            "queue_credits","processing_out"
        }
        invoke(write(folded,"overview"), "--out", base/"overview")
        folded_root,_ = inspect(base/"overview",folded,removed=removed)
        assert 15*720/int(folded_root.get("width")) >= 12

        edited = copy.deepcopy(small)
        edited["connectionLabels"] = "explicit"
        edited["connections"][4]["label"] = "读回資料𣎴"
        edited["connections"].append({"id":"bidirectional", "type":"data", "from":"host","to":"sink","direction":"bidirectional"})
        invoke(write(edited,"labels"), "--out", base/"labels")
        r,_ = inspect(base/"labels",edited)
        line = r.find(".//*[@data-connection='bidirectional']")
        for key,ref in [("marker-start","0"),("marker-end","9")]:
            marker = r.find(f".//*[@id='{line.get(key)[5:-1]}']")
            assert marker.get("orient") == "auto" and marker.get("refX") == ref
        assert "读回資料𣎴" in "".join(r.find(".//*[@data-connection-label='output_data']").itertext())

        for name, changed, location in [
            ("unknown-port", {"from": "system:unknown"}, "/connections/0/from"),
            ("reversed-port", {"to": "system:data_out"}, "/connections/0/to"),
            ("unknown-type", {"type": "absent"}, "/connections/0/type"),
            ("bad-label", {"label": "request\x01"}, "/connections/0/label"),
        ]:
            invalid = copy.deepcopy(small)
            invalid["connections"][0].update(changed)
            missing = base / name
            error = invoke(write(invalid,name), "--out", missing, success=False).stderr
            assert location in error and not missing.exists()
        dense["connections"][7]["width"] = 64
        error = invoke(write(dense,"width"), "--check", success=False).stderr
        assert "/connections/7/width" in error
        invoke(small_path, "--out", base/"only-svg", "--format", "svg")
        invoke(small_path, "--out", base/"only-png", "--format", "png")
        assert set(p.suffix for p in (base/"only-svg").iterdir()) == {".svg"}
        assert set(p.suffix for p in (base/"only-png").iterdir()) == {".png"}
    print("Block diagram config, nested and folded geometry, fixed endpoints, 13-color legend, monochrome printing, labels, formats and invalid inputs verified.")


if __name__ == "__main__":
    test()
