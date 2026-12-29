"""Verify offline typography and visual style options against normal CLI output."""
import json
from pathlib import Path
import struct
import tempfile
from xml.etree import ElementTree as ET

from check_block import ROOT, SVG, invoke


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


def test():
    systems = {
        "classic":("#FFFFFF", "Noto Sans CJK SC"), "compact":("#FFFFFF","Roboto"),
        "publication":("#FFFFFF","Noto Sans CJK SC"), "blueprint":("#F3F8FF","IBM Plex Mono"),
        "daylight":("#FFFFFF","Roboto"), "warm":("#FFF9F0","Noto Sans CJK SC"),
        "dark":("#111923","Roboto"), "contrast":("#FFFFFF","Noto Sans CJK SC"),
        "presentation":("#FFFFFF","Roboto")
    }
    path = ROOT/"examples/styles"
    assert {item.stem for item in path.glob("*.json")} == systems.keys()
    pngs = set()
    with tempfile.TemporaryDirectory() as working:
        work = Path(working)
        for name,(canvas,family) in systems.items():
            output = work/name
            invoke(path/f"{name}.json","--out",output)
            root,png = parse(output)
            pngs.add(png)
            picture = root.find(".//*[@data-plot='block-diagram']")
            assert root.find(SVG+"rect").get("fill") == canvas
            assert root.get("font-family").startswith(family)
            backgrounds = {canvas,*[r.get("fill") for r in picture.findall(".//*[@data-module]")]}
            routes = picture.findall(".//*[@data-connection]")
            assert len(routes) == 8 and len(picture.findall(".//*[@data-connection-label]")) == 4
            for route in routes:
                assert min(contrast(route.get("stroke"),color) for color in backgrounds) >= 3
            for line in root.iter(SVG+"text"):
                assert min(contrast(line.get("fill"),color) for color in backgrounds) >= 4.5
            if name == "publication":
                assert {route.get("stroke") for route in routes} == {"#222222"}
                assert picture.findall(".//*[@data-print-key]")
        assert len(pngs) == len(systems)

        source = json.loads((path/"classic.json").read_text(encoding="utf-8"))
        def save(data,label):
            file = work/f"{label}.json"
            file.write_text(json.dumps(data,ensure_ascii=False),encoding="utf-8")
            return file
        # Equal estimated geometry for these two sans families isolates a real PNG font change.
        invoke(save({**source,"visual":{"font":"roboto"}},"roboto"),"--out",work/"roboto")
        plain_root,plain = parse(work/"classic")
        roboto_root,roboto = parse(work/"roboto")
        assert roboto != plain
        assert [e.get("d") for e in roboto_root.findall(".//*[@data-connection]")] == [
            e.get("d") for e in plain_root.findall(".//*[@data-connection]")
        ]

        custom = {**source,"theme":"platform","style":"dark","visual":{
            "arrowLength":13,"arrowWidth":9,"lineWidth":3.4,"lineColor":"#A1D2FF",
            "systemText":{"size":22,"weight":400},"moduleText":{"size":18,"weight":400},
            "connectionText":{"size":15,"weight":700}
        }}
        invoke(save(custom,"custom"),"--out",work/"custom")
        root,_=parse(work/"custom")
        assert root.find(".//*[@data-legend]") is None
        assert root.find(".//*[@data-connection]").get("stroke") == "#A1D2FF"
        assert root.find(f".//{SVG}marker").get("markerWidth") == "13"
        assert root.find(f".//{SVG}marker").get("markerHeight") == "9"
        assert root.find(f".//{SVG}g[@stroke-width='3.4']") is not None
        for size,weight in [(22,400),(18,400),(15,700)]:
            assert root.find(f".//{SVG}text[@font-size='{size}'][@font-weight='{weight}']") is not None

        bad = {**source,"style":"dark","visual":{"textColor":"#182738"}}
        error = invoke(save(bad,"contrast"),"--check",success=False).stderr
        assert "/visual/textColor" in error
        error = invoke(save({**source,"style":"absent"},"unknown"),"--check",success=False).stderr
        assert "/style" in error
    print("Nine complete styles, actual offline fonts, color contrast, custom sizes, arrow geometry and bad options verified.")


if __name__ == "__main__":
    test()
