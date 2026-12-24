#!/usr/bin/env bash
set -euo pipefail

usage() {
  echo "Usage: bash scripts/package-linux.sh GNU_NODE_ARCHIVE MUSL_NODE_ARCHIVE OUT_DIRECTORY [LOCKED_DEPS_DIRECTORY]" >&2
  exit 2
}

[[ $# -ge 3 && $# -le 4 ]] || usage
[[ $(uname -s) == Linux && $(uname -m) == x86_64 ]] || { echo "Build on glibc-based Linux x86_64." >&2; exit 2; }
source_dir=$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")/.." && pwd)
gnu_archive=$(realpath -- "$1")
musl_archive=$(realpath -- "$2")
mkdir -p -- "$3"
out=$(cd -- "$3" && pwd)
deps=${4:-}
release=node-v22.17.0-linux-x64
case "$gnu_archive" in
  *.tar.xz) gnu_sha=325c0f1261e0c61bcae369a1274028e9cfb7ab7949c05512c5b1e630f7e80e12 ;;
  *.tar.gz) gnu_sha=0fa01328a0f3d10800623f7107fbcd654a60ec178fab1ef5b9779e94e0419e1a ;;
  *.tar) gnu_sha=5e128ee3d75d1c77aaca619c82d8a51f58122aa6813e53edaffcbcd524acf18b ;;
  *) usage ;;
esac
musl_sha=830808c21d263bae5d0718ed61f7b6404693315d4b28e2ae6c5dc1b1f89fb2cb
printf '%s  %s\n' "$gnu_sha" "$gnu_archive" "$musl_sha" "$musl_archive" |
  sha256sum --check --status || { echo "Unexpected Node.js release digest." >&2; exit 1; }

stage=$(mktemp -d)
tmp_archive=$(mktemp -- "$out/.doc-diagrams.XXXXXXXX")
trap 'rm -rf -- "$stage"; rm -f -- "$tmp_archive"' EXIT
tar -xf "$gnu_archive" -C "$stage" "$release/bin/node" "$release/LICENSE" "$release/lib/node_modules/npm"
tar -xf "$musl_archive" -C "$stage" "$release-musl/bin/node" "$release-musl/LICENSE"
node="$stage/$release/bin/node"
npm="$stage/$release/lib/node_modules/npm/bin/npm-cli.js"
version=$("$node" -p "require(process.argv[1]).version" "$source_dir/package.json") || {
  echo "Build on glibc-based Linux x86_64 with the C++ runtime installed." >&2
  exit 1
}
name="doc-diagrams-$version-linux-x86_64"
bundle="$stage/$name"
mkdir -p -- "$bundle/bin" "$bundle/runtime" "$bundle/docs" "$bundle/fonts"
install -m 755 "$node" "$bundle/runtime/node-gnu"
install -m 755 "$stage/$release-musl/bin/node" "$bundle/runtime/node-musl"
install -m 644 "$stage/$release/LICENSE" "$bundle/runtime/LICENSE-Node-gnu"
install -m 644 "$stage/$release-musl/LICENSE" "$bundle/runtime/LICENSE-Node-musl"
(cd -- "$source_dir"; sha256sum --check fonts/SHA256SUMS)
cp -R -- "$source_dir/src" "$source_dir/schemas" "$source_dir/examples" "$bundle/"
cp -- "$source_dir"/fonts/*.otf "$source_dir/fonts/OFL-Noto-CJK.txt" "$source_dir/fonts/SHA256SUMS" "$bundle/fonts/"
cp -- "$source_dir/bin/doc-diagrams.mjs" "$bundle/bin/"
install -m 755 "$source_dir/bin/doc-diagrams" "$bundle/bin/doc-diagrams"
cp -- "$source_dir/package.json" "$source_dir/package-lock.json" "$source_dir/README.md" "$source_dir/AGENTS.md" "$bundle/"
cp -- "$source_dir/docs/flowchart-config.md" "$source_dir/docs/flowchart-design.md" "$source_dir/docs/offline-validation.md" \
  "$source_dir/docs/other-modes.md" "$bundle/docs/"

install_deps() {
  "$node" "$npm" ci --prefix "$1" --os=linux --cpu=x64 --libc="$2" \
    --omit=dev --ignore-scripts --no-bin-links --no-audit --no-fund
  rm -f -- "$1/node_modules/.package-lock.json"
}

if [[ -n "$deps" ]]; then
  cmp -- "$source_dir/package-lock.json" "$deps/package-lock.json"
  mkdir -- "$bundle/node_modules"
  find "$deps/node_modules" -mindepth 1 -maxdepth 1 ! -name '.*' -exec cp -R -t "$bundle/node_modules" -- {} +
else
  alt="$stage/musl-deps"
  mkdir -- "$alt"
  cp -- "$bundle/package.json" "$bundle/package-lock.json" "$alt/"
  install_deps "$bundle" glibc
  install_deps "$alt" musl
  cp -R -- "$alt/node_modules/@resvg/resvg-js-linux-x64-musl" "$bundle/node_modules/@resvg/"
fi
"$node" "$npm" ls --prefix "$bundle" --omit=dev --all >/dev/null
for abi in gnu musl; do
  test -s "$bundle/node_modules/@resvg/resvg-js-linux-x64-$abi/resvgjs.linux-x64-$abi.node"
done

"$bundle/bin/doc-diagrams" flowchart "$bundle/examples/stream-buffer.json" --out "$stage/smoke"
tar --sort=name --owner=0 --group=0 --numeric-owner --mtime='2025-01-01T00:00:00Z' -C "$stage" -cf - "$name" | gzip -n > "$tmp_archive"
chmod 644 -- "$tmp_archive"
mv -f -- "$tmp_archive" "$out/$name.tar.gz"
(cd -- "$out"; sha256sum "$name.tar.gz" > "$name.tar.gz.sha256")
echo "$out/$name.tar.gz"
