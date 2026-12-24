#!/usr/bin/env bash
set -euo pipefail
[[ $# == 3 ]] || { echo "Usage: bash scripts/verify-offline.sh UBUNTU_BASE RELEASE EVIDENCE_DIR" >&2; exit 2; }
[[ $(id -u) == 0 ]] || { echo "Root is required to enter a separate network namespace and chroot." >&2; exit 2; }
base=$(realpath -- "$1")
release=$(realpath -- "$2")
mkdir -p -- "$3"
evidence=$(cd -- "$3" && pwd)
echo "e77b6f10c2590cef872b33ee9f635a0e3fd1f57fb074c0e52b5c7f56147a0c86  $base" | sha256sum --check --status
stage=$(mktemp -d)
trap 'rm -rf -- "$stage"' EXIT
tar -xzf "$base" -C "$stage"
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
    echo \"\$PRETTY_NAME\"
    [ \"\$VERSION_ID\" = 24.04 ]
    uid=\$(id -u)
    [ \"\$uid\" = 65534 ]
    echo \"uid: \$uid\"
    if command -v node || command -v npm || command -v docker; then exit 1; fi
    cd /tmp
    export PATH=/nonexistent
    tool=\"/check/\$BUNDLE/bin/doc-diagrams\"
    sample=\"/check/\$BUNDLE/examples/stream-buffer.json\"
    \"/check/\$BUNDLE/runtime/node\" --version
    \"\$tool\" flowchart \"\$sample\" --check
    \"\$tool\" flowchart \"\$sample\" --out /tmp/output
    for example in handshake dense-io complex-transaction complex-long-labels; do
      \"\$tool\" flowchart \"/check/\$BUNDLE/examples/\$example.json\" --out \"/tmp/\$example\"
      [ -s \"/tmp/\$example/flowchart.svg\" ] && [ -s \"/tmp/\$example/flowchart.png\" ]
    done
    \"\$tool\" flowchart \"\$sample\" --out /tmp/svg-only --format svg
    [ -s /tmp/svg-only/flowchart.svg ] && [ ! -e /tmp/svg-only/flowchart.png ]
    \"\$tool\" flowchart \"\$sample\" --out /tmp/png-only --format png
    [ -s /tmp/png-only/flowchart.png ] && [ ! -e /tmp/png-only/flowchart.svg ]
    printf \"%s\" \"{}\" > /tmp/bad.json
    if \"\$tool\" flowchart /tmp/bad.json --out /tmp/bad; then exit 1; fi
    [ ! -e /tmp/bad ]
    if \"\$tool\" dut \"\$sample\" --out /tmp/not-supported; then exit 1; fi
    [ ! -e /tmp/not-supported ]
  "
' > "$evidence/offline.log" 2>&1 || { cat "$evidence/offline.log"; exit 1; }
mkdir -p -- "$evidence/offline-images"
cp -- "$stage"/tmp/output/flowchart.{svg,png} "$evidence/offline-images/"
for example in handshake dense-io complex-transaction complex-long-labels; do
  install -d -- "$evidence/$example"
  cp -- "$stage/tmp/$example"/flowchart.{svg,png} "$evidence/$example/"
done
{ echo "archive SHA-256:"; sha256sum "$release"; } >> "$evidence/offline.log"
cat "$evidence/offline.log"
