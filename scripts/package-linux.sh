#!/usr/bin/env bash
set -euo pipefail

usage() {
  echo "Usage: bash scripts/package-linux.sh [--libc=glibc|--libc=musl] NODE_ARCHIVE OUT_DIRECTORY [LOCKED_DEPS_DIRECTORY]" >&2
  exit 2
}
libc=glibc
if [[ ${1:-} == --libc=* ]]; then
  libc=${1#--libc=}
  shift
fi
[[ $# -ge 2 && $# -le 3 ]] || usage
[[ $(uname -s) == Linux && $(uname -m) == x86_64 ]] || { echo "Build on Linux x86_64." >&2; exit 2; }
source_dir=$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")/.." && pwd)
archive=$(realpath -- "$1")
mkdir -p -- "$2"
out=$(cd -- "$2" && pwd)
deps=${3:-}
node_release="node-v22.17.0-linux-x64"
case "$libc:$archive" in
  glibc:*.tar.xz) expected=325c0f1261e0c61bcae369a1274028e9cfb7ab7949c05512c5b1e630f7e80e12 ;;
  glibc:*.tar.gz) expected=0fa01328a0f3d10800623f7107fbcd654a60ec178fab1ef5b9779e94e0419e1a ;;
  glibc:*.tar) expected=5e128ee3d75d1c77aaca619c82d8a51f58122aa6813e53edaffcbcd524acf18b ;;
  musl:*.tar.xz) expected=830808c21d263bae5d0718ed61f7b6404693315d4b28e2ae6c5dc1b1f89fb2cb
    node_release="${node_release}-musl" ;;
  *) usage ;;
esac
echo "$expected  $archive" | sha256sum --check --status || { echo "Unexpected Node.js release digest." >&2; exit 1; }

stage=$(mktemp -d)
tmp_archive=$(mktemp -- "$out/.doc-diagrams.XXXXXXXX")
trap 'rm -rf -- "$stage"; rm -f -- "$tmp_archive"' EXIT
tar -xf "$archive" -C "$stage" "$node_release/bin/node" "$node_release/LICENSE" "$node_release/lib/node_modules/npm"
node="$stage/$node_release/bin/node"
npm="$stage/$node_release/lib/node_modules/npm/bin/npm-cli.js"
version=$("$node" -p "require(process.argv[1]).version" "$source_dir/package.json") || {
  printf 'Build the %s bundle in a matching Linux environment with the C++ runtime installed.\n' "$libc" >&2
  exit 1
}
name="doc-diagrams-$version-linux-x86_64-$libc"
bundle="$stage/$name"
mkdir -p -- "$bundle/bin" "$bundle/runtime" "$bundle/docs" "$bundle/fonts"
install -m 755 "$node" "$bundle/runtime/node"
install -m 644 "$stage/$node_release/LICENSE" "$bundle/runtime/LICENSE-Node"
(cd -- "$source_dir"; sha256sum --check fonts/SHA256SUMS)
cp -R -- "$source_dir/src" "$source_dir/schemas" "$source_dir/examples" "$bundle/"
cp -- "$source_dir"/fonts/*.otf "$source_dir/fonts/OFL-Noto-CJK.txt" "$source_dir/fonts/SHA256SUMS" "$bundle/fonts/"
cp -- "$source_dir/bin/doc-diagrams.mjs" "$bundle/bin/"
cp -- "$source_dir/package.json" "$source_dir/package-lock.json" "$source_dir/README.md" "$source_dir/AGENTS.md" "$bundle/"
cp -- "$source_dir/docs/flowchart-config.md" "$source_dir/docs/flowchart-design.md" "$source_dir/docs/offline-validation.md" \
  "$source_dir/docs/other-modes.md" "$bundle/docs/"

if [[ -n "$deps" ]]; then
  cmp -- "$source_dir/package-lock.json" "$deps/package-lock.json"
  mkdir -- "$bundle/node_modules"
  find "$deps/node_modules" -mindepth 1 -maxdepth 1 ! -name '.*' -exec cp -R -t "$bundle/node_modules" -- {} +
else
  "$node" "$npm" ci --prefix "$bundle" --os=linux --cpu=x64 --libc="$libc" --omit=dev --ignore-scripts --no-bin-links --no-audit --no-fund
  rm -f -- "$bundle/node_modules/.package-lock.json"
fi
"$node" "$npm" ls --prefix "$bundle" --omit=dev --all >/dev/null
case "$libc" in
  glibc) resvg_abi=gnu; other_abi=musl ;;
  musl) resvg_abi=musl; other_abi=gnu ;;
esac
rm -rf -- "$bundle/node_modules/@resvg/resvg-js-linux-x64-$other_abi"
test -f "$bundle/node_modules/@resvg/resvg-js-linux-x64-$resvg_abi/resvgjs.linux-x64-$resvg_abi.node"
cat > "$bundle/bin/doc-diagrams" <<'WRAPPER'
#!/bin/sh
set -eu
case "$0" in
  */*) parent=${0%/*} ;;
  *) parent=. ;;
esac
location=$(CDPATH='' cd -- "$parent" && pwd)
exec "$location/../runtime/node" "$location/doc-diagrams.mjs" "$@"
WRAPPER
chmod 755 "$bundle/bin/doc-diagrams"

"$bundle/bin/doc-diagrams" flowchart "$bundle/examples/stream-buffer.json" --out "$stage/smoke"
tar --sort=name --owner=0 --group=0 --numeric-owner --mtime='2025-01-01T00:00:00Z' -C "$stage" -cf - "$name" | gzip -n > "$tmp_archive"
mv -f -- "$tmp_archive" "$out/$name.tar.gz"
(cd -- "$out"; sha256sum "$name.tar.gz" > "$name.tar.gz.sha256")
echo "$out/$name.tar.gz"
