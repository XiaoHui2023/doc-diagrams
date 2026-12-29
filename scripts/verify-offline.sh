#!/usr/bin/env bash
set -euo pipefail
[[ $# == 4 ]] || { echo "Usage: bash scripts/verify-offline.sh LINUX_ROOTFS ROOTFS_SHA256 RELEASE EVIDENCE_DIR" >&2; exit 2; }
[[ $(id -u) == 0 ]] || { echo "Root is required to enter a separate network namespace and chroot." >&2; exit 2; }
base=$(realpath -- "$1")
[[ $2 =~ ^[a-f0-9]{64}$ ]] || { echo "Expected a pinned root filesystem SHA-256." >&2; exit 2; }
release=$(realpath -- "$3")
mkdir -p -- "$4"
evidence=$(cd -- "$4" && pwd)
printf '%s  %s\n' "$2" "$base" | sha256sum --check --status
stage=$(mktemp -d)
trap 'rm -rf -- "$stage"' EXIT
tar -xf "$base" -C "$stage"
if [[ ! -c "$stage/dev/null" ]]; then
  install -d -m 755 "$stage/dev"
  mknod -m 666 "$stage/dev/null" c 1 3
fi
install -d -m 755 "$stage/check"
tar -xzf "$release" -C "$stage/check"
bundle=$(basename -- "$release" .tar.gz)
chmod 755 "$stage"
export stage bundle
unshare --net -- /bin/bash -euc '
  interfaces=$(awk -F: "NR > 2 {gsub(/[[:space:]]/, \"\", \$1); print \$1}" /proc/net/dev)
  [[ "$interfaces" == lo ]]
  printf "network interfaces: %s\n" "$interfaces"
  chroot --userspec=65534:65534 "$stage" /usr/bin/env -i HOME=/tmp PATH=/usr/bin:/bin LANG=C.UTF-8 BUNDLE="$bundle" /bin/sh -euc "
    . /etc/os-release
    printf \"%s\\n\" \"\$PRETTY_NAME\"
    printf \"distribution: %s %s\\n\" \"\$ID\" \"\${VERSION_ID:-rolling}\"
    [ \"\$(uname -m)\" = x86_64 ]
    uid=\$(id -u)
    [ \"\$uid\" = 65534 ]
    echo \"uid: \$uid\"
    if command -v node || command -v npm || command -v docker; then exit 1; fi
    cd /tmp
    export PATH=/nonexistent
    tool=\"/check/\$BUNDLE/bin/doc-diagrams\"
    sample=\"/check/\$BUNDLE/examples/stream-buffer.json\"
    \"\$tool\" flowchart \"\$sample\" --check
    \"\$tool\" flowchart \"\$sample\" --out /tmp/output
    for example in handshake dense-io complex-transaction complex-long-labels complex-cjk; do
      \"\$tool\" flowchart \"/check/\$BUNDLE/examples/\$example.json\" --out \"/tmp/\$example\"
      [ -s \"/tmp/\$example/flowchart.svg\" ]
      [ -s \"/tmp/\$example/flowchart.png\" ]
    done
    \"\$tool\" flowchart \"\$sample\" --out /tmp/svg-only --format svg
    [ -s /tmp/svg-only/flowchart.svg ]
    [ ! -e /tmp/svg-only/flowchart.png ]
    \"\$tool\" flowchart \"\$sample\" --out /tmp/png-only --format png
    [ -s /tmp/png-only/flowchart.png ]
    [ ! -e /tmp/png-only/flowchart.svg ]
    printf \"%s\" \"{}\" > /tmp/bad.json
    if \"\$tool\" flowchart /tmp/bad.json --out /tmp/bad; then exit 1; fi
    [ ! -e /tmp/bad ]
    for example in block-rtl block-platform block-dense; do
      config=\"/check/\$BUNDLE/examples/\$example.json\"
      \"\$tool\" block-diagram \"\$config\" --check
      \"\$tool\" block-diagram \"\$config\" --out \"/tmp/\$example\"
      [ -s \"/tmp/\$example/block-diagram.svg\" ]
      [ -s \"/tmp/\$example/block-diagram.png\" ]
    done
    for config in /check/\$BUNDLE/examples/styles/*.json; do
      [ -f \"\$config\" ]
      style=\${config##*/}
      folder=\"/tmp/style-\${style%.json}\"
      \"\$tool\" block-diagram \"\$config\" --out \"\$folder\"
      [ -s \"\$folder/block-diagram.svg\" ]
      [ -s \"\$folder/block-diagram.png\" ]
    done
    if \"\$tool\" block-diagram \"\$sample\" --out /tmp/wrong-mode; then exit 1; fi
    [ ! -e /tmp/wrong-mode ]
  "
' > "$evidence/offline.log" 2>&1 || { cat "$evidence/offline.log"; exit 1; }
mkdir -p -- "$evidence/offline-images"
cp -- "$stage"/tmp/output/flowchart.{svg,png} "$evidence/offline-images/"
for example in handshake dense-io complex-transaction complex-long-labels complex-cjk; do
  install -d -- "$evidence/$example"
  cp -- "$stage/tmp/$example"/flowchart.{svg,png} "$evidence/$example/"
done
for example in block-rtl block-platform block-dense; do
  mkdir -p -- "$evidence/$example"
  cp -- "$stage/tmp/$example/block-diagram."{svg,png} "$evidence/$example/"
done
for style in "$stage"/tmp/style-*; do
  install -d -- "$evidence/${style##*/}"
  cp -- "$style"/block-diagram.{svg,png} "$evidence/${style##*/}/"
done
{ echo "archive SHA-256:"; sha256sum "$release"; } >> "$evidence/offline.log"
cat "$evidence/offline.log"
