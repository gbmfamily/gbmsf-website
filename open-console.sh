#!/bin/sh
# Opens the GBMSF Console. Use "./open-console.sh setup" the first time (before the website is online).
cd "$(dirname "$0")"
if [ "$1" = "setup" ]; then T="admin/index.html"; else T="https://gbmsf.org/admin/"; fi
if command -v xdg-open >/dev/null 2>&1; then xdg-open "$T"; else open "$T"; fi
