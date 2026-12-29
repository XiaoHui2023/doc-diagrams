#!/usr/bin/env bash
set -euo pipefail

usage() {
  echo "Usage: bash scripts/package-linux.sh NODE_ARCHIVE PINNED_LINUX_ROOTFS OUT_DIRECTORY [LOCKED_DEPS_DIRECTORY]" >&2
  exit 2
}

[[ $# -ge 3 && $# -le 4 ]] || usage
[[ $(uname -s) == Linux && $(uname -m) == x86_64 ]] || { echo "Build on glibc-based Linux x86_64." >&2; exit 2; }
source_dir=$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")/.." && pwd)
node_archive=$(realpath -- "$1")
runtime_archive=$(realpath -- "$2")
mkdir -p -- "$3"
out=$(cd -- "$3" && pwd)
deps=${4:-}
release=node-v22.17.0-linux-x64
case "$node_archive" in
  *.tar.xz) gnu_sha=325c0f1261e0c61bcae369a1274028e9cfb7ab7949c05512c5b1e630f7e80e12 ;;
  *.tar.gz) gnu_sha=0fa01328a0f3d10800623f7107fbcd654a60ec178fab1ef5b9779e94e0419e1a ;;
  *.tar) gnu_sha=5e128ee3d75d1c77aaca619c82d8a51f58122aa6813e53edaffcbcd524acf18b ;;
  *) usage ;;
esac
runtime_sha=e77b6f10c2590cef872b33ee9f635a0e3fd1f57fb074c0e52b5c7f56147a0c86
printf '%s  %s\n' "$gnu_sha" "$node_archive" "$runtime_sha" "$runtime_archive" |
  sha256sum --check --status || { echo "Unexpected Node.js or Linux runtime source digest." >&2; exit 1; }

stage=$(mktemp -d)
tmp_archive=$(mktemp -- "$out/.doc-diagrams.XXXXXXXX")
trap 'rm -rf -- "$stage"; rm -f -- "$tmp_archive"' EXIT
tar -xf "$node_archive" -C "$stage" "$release/bin/node" "$release/LICENSE" "$release/lib/node_modules/npm"
node="$stage/$release/bin/node"
npm="$stage/$release/lib/node_modules/npm/bin/npm-cli.js"
version=$("$node" -p "require(process.argv[1]).version" "$source_dir/package.json") || {
  echo "Build on glibc-based Linux x86_64 with the C++ runtime installed." >&2
  exit 1
}
name="doc-diagrams-$version-linux-x86_64"
bundle="$stage/$name"
mkdir -p -- "$bundle/bin" "$bundle/runtime/lib" "$bundle/docs" "$bundle/fonts"
install -m 755 "$node" "$bundle/runtime/node"
strip --strip-unneeded "$bundle/runtime/node"
install -m 644 "$stage/$release/LICENSE" "$bundle/runtime/LICENSE-Node"
linux_lib=usr/lib/x86_64-linux-gnu
libraries=(ld-linux-x86-64.so.2 libc.so.6 libdl.so.2 libm.so.6 libpthread.so.0 librt.so.1 libgcc_s.so.1 libstdc++.so.6.0.33)
tar -xf "$runtime_archive" -C "$stage" "${libraries[@]/#/$linux_lib/}" \
  usr/share/doc/libc6/copyright usr/share/doc/gcc-14-base/copyright
for library in "${libraries[@]}"; do
  install -m 755 "$stage/$linux_lib/$library" "$bundle/runtime/lib/${library%.0.33}"
done
install -m 644 "$stage/usr/share/doc/libc6/copyright" "$bundle/runtime/COPYING-glibc"
install -m 644 "$stage/usr/share/doc/gcc-14-base/copyright" "$bundle/runtime/COPYING-gcc"
cp -- "$source_dir/docs/runtime-sources.md" "$bundle/runtime/SOURCES.md"
(cd -- "$source_dir"; sha256sum --check fonts/SHA256SUMS)
cp -R -- "$source_dir/src" "$source_dir/schemas" "$source_dir/examples" "$bundle/"
cp -- "$source_dir"/fonts/*.{otf,ttf} "$source_dir/fonts/coverage.json" "$source_dir"/fonts/OFL-*.txt "$source_dir/fonts/SHA256SUMS" "$bundle/fonts/"
cp -- "$source_dir/bin/doc-diagrams.mjs" "$bundle/bin/"
install -m 755 "$source_dir/bin/doc-diagrams" "$bundle/bin/doc-diagrams"
cp -- "$source_dir/package.json" "$source_dir/package-lock.json" "$source_dir/README.md" "$source_dir/AGENTS.md" "$bundle/"
cp -- "$source_dir/docs/flowchart-config.md" "$source_dir/docs/flowchart-design.md" "$source_dir/docs/offline-validation.md" \
  "$source_dir/docs/other-modes.md" "$source_dir/docs/block-diagram-config.md" "$source_dir/docs/block-diagram-styles.md" "$bundle/docs/"

if [[ -n "$deps" ]]; then
  cmp -- "$source_dir/package-lock.json" "$deps/package-lock.json"
  mkdir -- "$bundle/node_modules"
  find "$deps/node_modules" -mindepth 1 -maxdepth 1 ! -name '.*' -exec cp -R -t "$bundle/node_modules" -- {} +
else
  "$node" "$npm" ci --prefix "$bundle" --os=linux --cpu=x64 --libc=glibc \
    --omit=dev --ignore-scripts --no-bin-links --no-audit --no-fund
  rm -f -- "$bundle/node_modules/.package-lock.json"
fi
"$node" "$npm" ls --prefix "$bundle" --omit=dev --all >/dev/null
test -s "$bundle/node_modules/@resvg/resvg-js-linux-x64-gnu/resvgjs.linux-x64-gnu.node"
rm -rf -- "$bundle/node_modules/@resvg/resvg-js-linux-x64-musl"
# The production renderer imports elk.bundled.js, with the worker included.
rm -f -- "$bundle/node_modules/elkjs/lib/elk-worker.js" "$bundle/node_modules/elkjs/lib/elk-worker.min.js"

"$bundle/bin/doc-diagrams" flowchart "$bundle/examples/stream-buffer.json" --out "$stage/smoke"
"$bundle/bin/doc-diagrams" block-diagram "$bundle/examples/block-rtl.json" --out "$stage/smoke"
"$bundle/bin/doc-diagrams" block-diagram "$bundle/examples/block-platform.json" --out "$stage/smoke-platform"
tar --sort=name --owner=0 --group=0 --numeric-owner --mtime='2025-01-01T00:00:00Z' -C "$stage" -cf - "$name" | gzip -9n > "$tmp_archive"
chmod 644 -- "$tmp_archive"
mv -f -- "$tmp_archive" "$out/$name.tar.gz"
(cd -- "$out"; sha256sum "$name.tar.gz" > "$name.tar.gz.sha256")
echo "$out/$name.tar.gz"
