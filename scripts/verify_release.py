"""Verify the exact release bundle and adapt the result to the host's managed gate."""
import argparse
import hashlib
import importlib
import json
import os
from pathlib import Path, PurePosixPath
import re
import subprocess
import sys
import tarfile

ROOT = Path(__file__).resolve().parents[1]
QUALITY = ROOT / "generated/acceptance"
POLICY = ROOT / ".codex/quality-gate.json"


def require(condition, message):
    if not condition:
        raise ValueError(message)


def digest(path):
    with path.open("rb") as stream:
        return hashlib.file_digest(stream, "sha256").hexdigest()


def verify():
    archive = QUALITY / "release.tar.gz"
    log = (QUALITY / "offline.log").read_text(encoding="utf-8")
    archive_sha = digest(archive)
    for marker in ("network interfaces: lo", "distribution:", "uid: 65534",
                   "/tmp/output/flowchart.svg", "/tmp/output/flowchart.png",
                   "/tmp/complex-cjk/flowchart.svg", "/tmp/complex-cjk/flowchart.png",
                   "/tmp/block-rtl/block-diagram.svg", "/tmp/block-rtl/block-diagram.png",
                   "/tmp/block-platform/block-diagram.svg", "/tmp/block-platform/block-diagram.png",
                   "/tmp/block-dense/block-diagram.svg", "/tmp/block-dense/block-diagram.png",
                   "/tmp/style-outline/block-diagram.png", "/tmp/style-publication/block-diagram.png", archive_sha):
        require(marker in log, f"offline evidence missing {marker}")
    version = json.loads((ROOT / "package.json").read_text(encoding="utf-8"))["version"]
    top = f"doc-diagrams-{version}-linux-x86_64"
    project_files = ["AGENTS.md", "README.md", "package.json", "package-lock.json",
                     "docs/flowchart-config.md", "docs/flowchart-design.md", "docs/offline-validation.md", "docs/other-modes.md",
                     "docs/block-diagram-config.md", "docs/block-diagram-styles.md", "bin/doc-diagrams", "bin/doc-diagrams.mjs",
                     "schemas/flowchart.schema.json", "schemas/block-diagram.schema.json", "fonts/coverage.json"]
    project_files.extend(path.relative_to(ROOT).as_posix() for path in (ROOT / "examples").rglob("*.json"))
    for directory, patterns in (("src", ("*.mjs",)), ("fonts", ("*.otf", "*.ttf", "OFL-*.txt", "SHA256SUMS"))):
        for pattern in patterns:
            project_files.extend(path.relative_to(ROOT).as_posix() for path in (ROOT / directory).glob(pattern))
    with tarfile.open(archive, "r:gz") as tar:
        members = tar.getmembers()
        for m in members:
            part = PurePosixPath(m.name)
            require(part.parts and part.parts[0] == top and ".." not in part.parts and (m.isdir() or m.isfile()),
                    f"unsafe archive member {m.name}")
        for local in project_files:
            entry = tar.getmember(f"{top}/{local}")
            stream = tar.extractfile(entry)
            source = (ROOT / local).read_bytes()
            if local == "bin/doc-diagrams":
                source = source.replace(b"\r\n", b"\n")
            require(stream is not None and hashlib.file_digest(stream, "sha256").hexdigest() == hashlib.sha256(source).hexdigest(),
                    f"stale archive content {local}")
        executables = ("runtime/node", "runtime/lib/ld-linux-x86-64.so.2", "bin/doc-diagrams")
        for name in (*executables, "runtime/LICENSE-Node", "runtime/COPYING-glibc", "runtime/COPYING-gcc",
                     "runtime/lib/libc.so.6", "runtime/lib/libstdc++.so.6", "runtime/lib/libgcc_s.so.1",
                     "fonts/OFL-Noto-CJK.txt", "node_modules/@resvg/resvg-js-linux-x64-gnu/resvgjs.linux-x64-gnu.node"):
            require(tar.getmember(f"{top}/{name}").size > 0, f"empty required member {name}")
        for entry in executables:
            require(tar.getmember(f"{top}/{entry}").mode & 0o111, f"entry not executable: {entry}")
        nodes = {m.name for m in members if m.isfile() and m.name.startswith(f"{top}/runtime/node")}
        require(nodes == {f"{top}/runtime/node"}, "unexpected runtime executables")
        require(all("/@resvg/resvg-js-linux-x64-musl" not in m.name for m in members), "unexpected musl package")
        actual_bin = {m.name.split("/")[-1] for m in members
                      if m.isfile() and m.name.startswith(f"{top}/bin/")}
        require(actual_bin == {"doc-diagrams", "doc-diagrams.mjs"}, "unexpected published CLI")
    subprocess.run([sys.executable, "-B", "tests/check_flow.py",
                    str(QUALITY / "flowchart.svg"), "--exercise"], cwd=ROOT, check=True, timeout=30)
    subprocess.run([sys.executable, "-B", "tests/check_block.py"], cwd=ROOT, check=True, timeout=35)
    subprocess.run([sys.executable, "-B", "tests/check_block_styles.py"], cwd=ROOT, check=True, timeout=40)
    print(f"Release archive and offline output match source data ({archive_sha}).")


def selected_runtime(control, selection):
    managed = control.parents[1].resolve()
    runtime = Path(selection["active_root"]).resolve()
    identity = selection["active_sha256"]
    require(re.fullmatch(r"[0-9a-f]{64}", identity) and runtime.name == identity,
            "unexpected host runtime identity")
    require(runtime.parent in {managed / "releases", managed / "runtime-releases"},
            "unexpected host runtime root")
    return runtime


def managed_receipt():
    keys = ["CODEX_GATE_CHALLENGE", "CODEX_GATE_POLICY_SHA256", "CODEX_GATE_COMMAND_SHA256"]
    context = {key: os.environ.get(key) for key in keys}
    require(all(context.values()), "managed gate context is required")
    control = Path(os.environ["ProgramData"]) / "OpenAI/Codex/control/bootstrap-selection.json"
    selection = json.loads(control.read_text(encoding="utf-8-sig"))
    runtime = selected_runtime(control, selection)
    sys.path.insert(0, str(runtime))
    host = importlib.import_module("gate_runtime.artifacts")
    api = importlib.import_module("gate_runtime.policy")
    policy = json.loads(POLICY.read_text(encoding="utf-8"))
    require(api.policy_sha256(policy) == context[keys[1]], "policy hash differs")
    require(api.delivery_command_sha256(policy) == context[keys[2]], "delivery command hash differs")
    verify()
    receipt = {
        "schema_version": 2,
        "status": "delivery-ready",
        "artifact_tree": host.artifact_tree(ROOT, policy),
        "policy_sha256": context[keys[1]],
        "delivery_command_sha256": context[keys[2]],
        "validator_id": policy["validator_id"],
        "challenge": context[keys[0]],
        "artifact_hashes": host.artifact_hashes(ROOT, policy),
    }
    destination = host.receipt_path(ROOT, policy)
    temporary = destination.with_suffix(".tmp")
    temporary.write_text(json.dumps(receipt, indent=2) + "\n", encoding="utf-8")
    temporary.replace(destination)


if __name__ == "__main__":
    args = argparse.ArgumentParser()
    args.add_argument("--managed", action="store_true")
    if args.parse_args().managed:
        managed_receipt()
    else:
        verify()
