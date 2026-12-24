"""Build the pinned simplified-Chinese fonts and legacy supplements."""
import argparse
import hashlib
import json
from pathlib import Path
import shutil

from fontTools import subset
from fontTools.ttLib import TTFont


INPUTS = {
    "NotoSansCJKsc-Regular.otf": "2c76254f6fc379fddfce0a7e84fb5385bb135d3e399294f6eeb6680d0365b74b",
    "NotoSansCJKsc-Bold.otf": "b5f0d1a190a7f9b43c310a8850630af12553df32c4c050543f9059732d9b4c0a",
    "NotoSansSC-Regular.otf": "faa6c9df652116dde789d351359f3d7e5d2285a2b2a1f04a2d7244df706d5ea9",
    "NotoSansSC-Bold.otf": "c6cb5a93abaa9edc8ee7463b7ebb7f42d618d40e6ed2f7a5371c97b0b64767c0",
}


def checksum(path):
    with path.open("rb") as source:
        return hashlib.file_digest(source, "sha256").hexdigest()


parser = argparse.ArgumentParser(description=__doc__)
parser.add_argument("upstream", type=Path)
parser.add_argument("output", type=Path)
args = parser.parse_args()
for filename, expected in INPUTS.items():
    if checksum(args.upstream / filename) != expected:
        raise SystemExit(f"Unexpected Noto input digest: {filename}")

args.output.mkdir(parents=True, exist_ok=True)
coverage = []
files = []
for weight in ("Regular", "Bold"):
    original = args.upstream / f"NotoSansCJKsc-{weight}.otf"
    primary = args.upstream / f"NotoSansSC-{weight}.otf"
    font = TTFont(original, recalcTimestamp=False)
    original_codes = set(font.getBestCmap())
    primary_codes = set(TTFont(primary).getBestCmap())
    if not primary_codes <= original_codes:
        raise SystemExit(f"Unexpected primary coverage: {weight}")
    supplemental = original_codes - primary_codes
    options = subset.Options()
    options.name_IDs = ["*"]
    tool = subset.Subsetter(options=options)
    tool.populate(unicodes=supplemental)
    tool.subset(font)
    supplement = args.output / f"NotoSansCJKsc-Supplement-{weight}.otf"
    font.save(supplement)
    if supplemental != set(TTFont(supplement).getBestCmap()):
        raise SystemExit(f"Incomplete generated supplemental coverage: {weight}")
    shutil.copyfile(primary, args.output / primary.name)
    coverage.append((original_codes, supplemental))
    files.extend([supplement, args.output / primary.name])
if coverage[0] != coverage[1]:
    raise SystemExit("Regular and Bold coverage differs")

original, supplemental = coverage[0]
manifest = args.output / "coverage.json"
manifest.write_text(json.dumps({"coveredCodePoints": len(original), "supplemental": sorted(supplemental)},
                               separators=(",", ":")) + "\n", encoding="utf-8", newline="\n")
files.append(manifest)
(args.output / "SHA256SUMS").write_text("".join(f"{checksum(path)}  fonts/{path.name}\n" for path in sorted(files)),
                                        encoding="utf-8", newline="\n")
