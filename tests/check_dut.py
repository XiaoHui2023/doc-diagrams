"""Test the DUT command against independently inspected SVG and PNG output."""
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


def invoke(source, *options, success=True):
    result = subprocess.run(
        ["node", str(ROOT / "bin/doc-diagrams.mjs"), "dut", str(source), *map(str, options)],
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
    root = ET.parse(out / "dut.svg").getroot()
    png = (out / "dut.png").read_bytes()
    assert png[:8] == b"\x89PNG\r\n\x1a\n"
    assert struct.unpack(">II", png[16:24]) == tuple(int(root.get(k))*2 for k in ("width","height"))
    assert not list(root.iter(SVG+"title"))
    legend = root.find(".//*[@data-legend='top-left']")
    plot = root.find(".//*[@data-plot='dut']")
    top = float(re.search(r"translate\([\d.]+ ([\d.]+)\)", plot.get("transform"))[1])
    assert all(float(t.get("y")) < top for t in legend.iter(SVG+"text"))
    swatches = {
        e.get("data-bus-type"): (e.find(SVG+"path").get("stroke"), "".join(e.find(SVG+"text").itertext()))
        for e in legend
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
    assert set(swatches) == {e["type"] for e in expected.values()}
    print_mode = config.get("lineStyle") == "print"
    if not print_mode:
        assert len({pair[0] for pair in swatches.values()}) == len(swatches)
        for entry in config["busTypes"]:
            if entry["id"] in swatches:
                assert swatches[entry["id"]][1].replace(" ", "") == entry["name"].replace(" ", "")
    else:
        assert all(pair[0] == "#222222" for pair in swatches.values())
        marks = [
            tuple(float(e.get(k)) for k in ("cx","cy","r"))
            for e in plot.findall(".//*[@data-print-key]/"+SVG+"circle")
        ]
        assert len(marks) == len(expected)
        for (x,y,r),(a,b,c) in combinations(marks,2):
            assert math.hypot(x-a,y-b) >= r+c-0.1
    routes = {}
    for line in plot.findall(".//*[@data-connection]"):
        id_ = line.get("data-connection")
        routes.setdefault(id_, []).append(line)
        assert line.get("stroke") == swatches[expected[id_]["type"]][0]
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
    assert {e.get("data-connection-label") for e in plot.findall(".//*[@data-connection-label]")} == {
        e["id"] for e in expected.values() if e.get("label")
    }
    return root, swatches


def test():
    small_path, dense_path = (ROOT / "examples" / f"dut-{name}.json" for name in ("system","dense"))
    small, dense = (json.loads(p.read_text(encoding="utf-8")) for p in (small_path,dense_path))
    with tempfile.TemporaryDirectory() as directory:
        base = Path(directory)
        for kind, source, config in [("small",small_path,small),("dense",dense_path,dense)]:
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
        default_routes = [e.attrib for e in ET.parse(base/"small"/"dut.svg").getroot().findall(".//*[@data-connection]")]
        for name,setting in [
            ("disabled",False),("square",True),("circle",{"shape":"circle"}),
            ("diamond",{"shape":"diamond"}),
            ("custom",{"shape":"polygon","points":[[0,-1],[1,0.65],[-1,0.65]]})
        ]:
            cfg = {**small,"boundaryMarkers":setting}
            invoke(write(cfg,name),"--out",base/name)
            r,_ = inspect(base/name,cfg)
            assert [e.attrib for e in r.findall(".//*[@data-connection]")] == default_routes
            same_png = (base/name/"dut.png").read_bytes() == (base/"small"/"dut.png").read_bytes()
            assert same_png == (not setting)

        base_dense = base/"dense"/"dut.svg"
        def colors(file):
            return {e.get("data-bus-type"):e.find(SVG+"path").get("stroke") for e in ET.parse(file).getroot().findall(".//*[@data-bus-type]")}
        reordered = {**dense,"busTypes":list(reversed(dense["busTypes"]))}
        invoke(write(reordered,"reordered"),"--out",base/"reordered","--format","svg")
        assert colors(base_dense) == colors(base/"reordered"/"dut.svg")
        seeded = {"colorSeed":23,**dense}
        seeded["busTypes"] = [dict(item) for item in dense["busTypes"]]
        seeded["busTypes"][0]["color"] = "#0B7468"
        invoke(write(seeded,"seeded"),"--out",base/"seeded")
        _,colored = inspect(base/"seeded",seeded)
        assert colored[seeded["busTypes"][0]["id"]][0] == "#0B7468"
        invoke(write({**seeded,"colorSeed":24},"new-seed"),"--out",base/"new-seed","--format","svg")
        assert colors(base/"new-seed"/"dut.svg") != colors(base/"seeded"/"dut.svg")
        assert colors(base/"new-seed"/"dut.svg")[seeded["busTypes"][0]["id"]] == "#0B7468"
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
        assert 16*720/int(folded_root.get("width")) >= 12

        edited = copy.deepcopy(small)
        edited["connections"][4]["label"] = "读回資料𣎴"
        edited["connections"].append({"id":"bidirectional", "type":"data", "from":"host","to":"sink","direction":"bidirectional"})
        invoke(write(edited,"labels"), "--out", base/"labels")
        r,_ = inspect(base/"labels",edited)
        line = r.find(".//*[@data-connection='bidirectional']")
        for key,ref in [("marker-start","0.5"),("marker-end","8.5")]:
            marker = r.find(f".//*[@id='{line.get(key)[5:-1]}']")
            assert marker.get("orient") == "auto" and marker.get("refX") == ref
        assert "读回資料𣎴" in "".join(r.find(".//*[@data-connection-label='output_data']").itertext())

        for name, changed, location in [
            ("unknown-port", {"from": "dut:unknown"}, "/connections/0/from"),
            ("reversed-port", {"to": "dut:data_out"}, "/connections/0/to"),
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
    print("DUT config, nested and folded geometry, fixed endpoints, 13-color legend, print keys, labels, formats and invalid inputs verified.")


if __name__ == "__main__":
    test()
