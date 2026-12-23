#!/usr/bin/env bash
# Usage: bash notify.sh "<message>" [png...]   docs/wiki/loop-scripts.md#notify
hook=$(cat ~/.board-discord-webhook 2>/dev/null) && [ -n "$hook" ] || exit 0
# Message goes via a file: Windows curl reads argv in the ANSI codepage and mangles UTF-8 (— → �).
msgfile=$(mktemp); trap 'rm -f "$msgfile"' EXIT
printf '%s' "$1" > "$msgfile"; shift
args=(); i=0
for f in "$@"; do
  [ -e "$f" ] && [ $i -lt 10 ] && args+=(-F "files[$i]=@$f") && i=$((i+1))
done
curl -sS --fail-with-body -o /dev/null -F "content=<$msgfile" "${args[@]}" "$hook"
