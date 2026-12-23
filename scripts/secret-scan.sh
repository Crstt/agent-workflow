#!/usr/bin/env bash
# Usage: bash scripts/secret-scan.sh <base sha> <head sha>
# Pinned, checksum-verified gitleaks. docs/guardrails.md#secret-scan
set -euo pipefail
version=8.30.1
case "$(uname -s)" in
  Linux)  asset=linux_x64.tar.gz;  sum=551f6fc83ea457d62a0d98237cbad105af8d557003051f41f3e7ca7b3f2470eb; exe=gitleaks ;;
  MINGW*|MSYS*|CYGWIN*) asset=windows_x64.zip; sum=d29144deff3a68aa93ced33dddf84b7fdc26070add4aa0f4513094c8332afc4e; exe=gitleaks.exe ;;
  *) echo "secret-scan: no pinned gitleaks for $(uname -s)" >&2; exit 1 ;;
esac
dir="${RUNNER_TEMP:-${TMPDIR:-/tmp}}/gitleaks-$version"
if [ ! -x "$dir/$exe" ]; then
  mkdir -p "$dir"
  curl -fsSL --retry 2 -o "$dir/$asset" "https://github.com/gitleaks/gitleaks/releases/download/v$version/gitleaks_${version}_$asset"
  echo "$sum  $dir/$asset" | sha256sum -c - >/dev/null || { echo "secret-scan: checksum mismatch for $asset" >&2; rm -f "$dir/$asset"; exit 1; }
  case "$asset" in *.zip) unzip -qo "$dir/$asset" -d "$dir" ;; *) tar -xzf "$dir/$asset" -C "$dir" ;; esac
fi
if [[ "$1" =~ ^0*$ ]]; then range="$2"; else range="$1..$2"; fi
"$dir/$exe" git --redact --no-banner --log-opts="$range" .
