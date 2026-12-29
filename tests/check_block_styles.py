"""Verify offline typography and visual style options against normal CLI output."""
import json
from pathlib import Path
import struct
import tempfile
import zlib
from xml.etree import ElementTree as ET

from check_block import POINT, ROOT, SVG, crosses, inspect, invoke


def luminance(color):
    channels = [int(color[i:i+2],16)/255 for i in (1,3,5)]
    linear = [c/12.92 if c<=0.04045 else ((c+0.055)/1.055)**2.4 for c in channels]
    return sum(c*w for c,w in zip(linear,(0.2126,0.7152,0.0722)))


def contrast(a,b):
    x,y=sorted((luminance(a),luminance(b)))
    return (y+0.05)/(x+0.05)


def parse(output):
    root = ET.parse(output/"block-diagram.svg").getroot()
    png = (output/"block-diagram.png").read_bytes()
    assert png[:8] == b"\x89PNG\r\n\x1a\n"
    assert struct.unpack(">II",png[16:24]) == tuple(int(root.get(k))*2 for k in ("width","height"))
    return root,png


def check_canvas_alpha(root,png):
    assert root.find(SVG+"rect") is None
    assert png[24:26] == bytes([8,6]), "PNG must contain 8-bit RGBA pixels"
    offset = 8
    data = bytearray()
    while offset < len(png):
        length, chunk = struct.unpack_from(">I4s",png,offset)
        if chunk == b"IDAT":
            data.extend(png[offset+8:offset+8+length])
        offset += 12+length
    # Filters have no neighbors for the first pixel in the top row.
    assert zlib.decompress(data)[4] == 0, "the top-left canvas pixel must be transparent"


def test():
    systems = {
        "classic":"Noto Sans CJK SC", "compact":"Roboto",
        "publication":"Roboto", "blueprint":"IBM Plex Mono",
        "daylight":"Roboto", "warm":"Noto Sans CJK SC",
        "outline":"Noto Sans CJK SC", "contrast":"Noto Sans CJK SC",
        "presentation":"Roboto"
    }
    path = ROOT/"examples/styles"
    assert {item.stem for item in path.glob("*.json")} == systems.keys()
    pngs = set()
    with tempfile.TemporaryDirectory() as working:
        work = Path(working)
        for name,family in systems.items():
            output = work/name
            invoke(path/f"{name}.json","--out",output)
            root,png = parse(output)
            pngs.add(png)
            picture = root.find(".//*[@data-plot='block-diagram']")
            check_canvas_alpha(root,png)
            assert root.get("font-family").startswith(family)
            modules = picture.findall(".//*[@data-module]")
            backgrounds = {"#FFFFFF","#F1F5F9","#FAF7F2",*(r.get("fill") for r in modules)} - {"none"}
            for module in modules:
                assert min(contrast(module.get("stroke"),color) for color in backgrounds) >= 3, name
            if name == "outline":
                assert all(module.get("fill") == "none" for module in modules)
                assert root.find(f".//{SVG}marker/{SVG}path").get("fill") == "none"
            routes = picture.findall(".//*[@data-connection]")
            assert len(routes) == 8 and len(picture.findall(".//*[@data-connection-label]")) == 4
            for route in routes:
                assert min(contrast(route.get("stroke"),color) for color in backgrounds) >= 3
            for line in root.iter(SVG+"text"):
                assert min(contrast(line.get("fill"),color) for color in backgrounds) >= 4.5
            if name == "publication":
                assert {route.get("stroke") for route in routes} == {"#222222"}
                assert not picture.findall(".//*[@data-print-key]")
                assert ["".join(key.itertext()) for key in root.findall(f".//*[@data-bus-type]/{SVG}text")] == ["请求总线","数据总线","控制总线","状态总线"]
        assert len(pngs) == len(systems)

        source = json.loads((path/"classic.json").read_text(encoding="utf-8"))
        def save(data,label):
            file = work/f"{label}.json"
            file.write_text(json.dumps(data,ensure_ascii=False),encoding="utf-8")
            return file
        publication = json.loads((path/"publication.json").read_text(encoding="utf-8"))
        publication.pop("style")
        invoke(save(publication,"default"),"--out",work/"default")
        assert parse(work/"default")[1] == parse(work/"publication")[1]
        assert (work/"default/block-diagram.svg").read_bytes() == (work/"publication/block-diagram.svg").read_bytes()
        publication["busTypes"][0]["name"] = "2 路请求"
        publication["connections"][0]["label"] = "通道 7"
        invoke(save(publication,"business-numbers"),"--out",work/"business-numbers")
        numeric_root,_ = parse(work/"business-numbers")
        assert "2 路请求" in "".join(numeric_root.find(".//*[@data-bus-type='request']").itertext())
        numeric_connection = publication["connections"][0]["id"]
        assert "通道 7" in "".join(numeric_root.find(f".//*[@data-connection-label='{numeric_connection}']").itertext())
        assert not numeric_root.findall(".//*[@data-print-key]")

        # Equal estimated geometry for these two sans families isolates a real PNG font change.
        invoke(save({**source,"visual":{"font":"roboto"}},"roboto"),"--out",work/"roboto")
        plain_root,plain = parse(work/"classic")
        roboto_root,roboto = parse(work/"roboto")
        assert roboto != plain
        assert [e.get("d") for e in roboto_root.findall(".//*[@data-connection]")] == [
            e.get("d") for e in plain_root.findall(".//*[@data-connection]")
        ]

        custom = {**source,"theme":"platform","style":"outline","boundaryMarkers":True,"visual":{
            "arrowLength":13,"arrowWidth":9,"lineWidth":3.4,"lineColor":"#264462",
            "lineJoin":"miter","boundaryMarkerSize":10,"systemBorderColor":"#284958","moduleBorderColor":"#536476",
            "layout":{"margin":36,"nodeGap":32,"layerGap":75,"moduleMinWidth":148,"groupPadding":27,"labelMaxWidth":112},
            "systemText":{"size":22,"weight":400},"moduleText":{"size":18,"weight":400},
            "connectionText":{"size":15,"weight":700}
        }}
        invoke(save(custom,"custom"),"--out",work/"custom")
        root,_=parse(work/"custom")
        assert root.find(".//*[@data-legend]") is None
        assert root.find(".//*[@data-connection]").get("stroke") == "#264462"
        assert root.find(f".//{SVG}marker").get("markerWidth") == "13"
        assert root.find(f".//{SVG}marker").get("markerHeight") == "9"
        assert root.find(f".//{SVG}g[@stroke-width='3.4']") is not None
        assert root.find(".//*[@data-plot]").get("transform") == "translate(36 36)"
        assert root.find(f".//{SVG}g[@stroke-width='3.4']").get("stroke-linejoin") == "miter"
        assert root.find(".//*[@data-module='system']").get("stroke") == "#284958"
        assert root.find(".//*[@data-module='host']").get("stroke") == "#536476"
        assert float(root.find(".//*[@data-module='host']").get("width")) >= 148
        assert root.find(f".//*[@data-port='system:request_in']/{SVG}rect").get("width") == "10"
        for size,weight in [(22,400),(18,400),(15,700)]:
            assert root.find(f".//{SVG}text[@font-size='{size}'][@font-weight='{weight}']") is not None

        legacy = {**source,"style":"dark","visual":{"background":"#101820"}}
        invoke(save(legacy,"legacy"),"--out",work/"legacy")
        assert (work/"legacy/block-diagram.svg").read_bytes() == (work/"outline/block-diagram.svg").read_bytes()
        assert (work/"legacy/block-diagram.png").read_bytes() == (work/"outline/block-diagram.png").read_bytes()

        legend = {**source,"visual":{"legendColumns":1,"legendSwatchWidth":38}}
        invoke(save(legend,"legend"),"--out",work/"legend")
        legend_root,_=parse(work/"legend")
        keys=legend_root.findall(f".//*[@data-bus-type]/{SVG}path")
        assert len(keys)==4 and len({item.get("d").split()[1] for item in keys})==4
        assert all(item.get("d").endswith("h38") for item in keys)

        dense = json.loads((ROOT/"examples/block-dense.json").read_text(encoding="utf-8"))
        dense.update(theme="platform",style="outline",direction="down",connectionLabels="explicit",lineColor="#345367")
        dense["visual"] = {"font":"roboto","layout":{"nodeGap":26,"layerGap":44,"groupPadding":20,"labelMaxWidth":160}}
        sides = {"west":"north","east":"south","north":"east","south":"west"}
        def rotate_ports(modules):
            for module in modules:
                for port in module.get("ports",[]):
                    port["side"] = sides[port["side"]]
                rotate_ports(module.get("modules",[]))
        rotate_ports(dense["modules"])
        selected_labels = {"external_in":"请求", "cross_group_data":"数据", "rewrite_error":"异常", "external_out":"结果"}
        for connection in dense["connections"]:
            if connection["id"] in selected_labels:
                connection["label"] = selected_labels[connection["id"]]
        invoke(save(dense,"dense-down"),"--out",work/"dense-down")
        inspect(work/"dense-down",dense)
        dense_root,_ = parse(work/"dense-down")
        routes = [[tuple(map(float,pair)) for pair in POINT.findall(route.get("d"))]
                  for route in dense_root.findall(".//*[@data-connection]")]
        headings = dense_root.findall(f".//*[@data-system-heading]/{SVG}text")
        assert len(headings) == 3
        for heading in headings:
            x,y,size = (float(heading.get(key)) for key in ("x","y","font-size"))
            box = (x,y-size,x+len("".join(heading.itertext()))*size,y+3)
            assert not any(crosses(a,b,box) for route in routes for a,b in zip(route,route[1:]))

        bad = {**source,"style":"outline","visual":{"textColor":"#EEEEEE"}}
        error = invoke(save(bad,"contrast"),"--check",success=False).stderr
        assert "/visual/textColor" in error
        error = invoke(save({**source,"style":"absent"},"unknown"),"--check",success=False).stderr
        assert "/style" in error
    print("Nine transparent light styles, three page surfaces, offline fonts, layout and marker overrides, and legacy compatibility verified.")


if __name__ == "__main__":
    test()
