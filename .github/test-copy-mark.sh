#!/usr/bin/env bash
# Marks every page of a build as the test copy, and keeps it out of search engines. test-copy-mark.sh <dist>
set -euo pipefail
printf '/*\n  X-Robots-Tag: noindex\n' > "$1/_headers"
BAR='<div style="background:#B3261E;color:#fff;text-align:center;font:700 13px/1.9 sans-serif">TEST COPY: use made-up details only</div>'
for f in "$1"/*.html; do sed -i -E "s~(<body[^>]*>)~\1$BAR~" "$f"; done
