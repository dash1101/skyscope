#!/usr/bin/env bash
# SkyScope one-line installer for Linux and macOS (no sudo).
#   curl -fsSL https://raw.githubusercontent.com/dash1101/skyscope/main/scripts/get.sh | bash
#   ... | bash -s -- --remove      to uninstall
set -euo pipefail

REPO="dash1101/skyscope"
DEST="${XDG_DATA_HOME:-$HOME/.local/share}/skyscope"
BIN="$HOME/.local/bin"

say() { printf '\033[1;36m▓▒░\033[0m %s\n' "$*"; }
die() { printf '\033[1;31m!!\033[0m %s\n' "$*" >&2; exit 1; }

if [ "${1:-}" = "--remove" ]; then
  rm -rf "$DEST" "$BIN/skyscope"
  say "SkyScope removed."
  exit 0
fi

PY="$(command -v python3 || true)"
[ -n "$PY" ] || die "SkyScope needs Python 3.8 or newer. Install python3 with your package manager, then run this again."
"$PY" -c 'import sys; sys.exit(0 if sys.version_info >= (3, 8) else 1)' || die "SkyScope needs Python 3.8 or newer."

say "Fetching SkyScope…"
TMP="$(mktemp -d)"
trap 'rm -rf "$TMP"' EXIT
curl -fsSL "https://github.com/$REPO/archive/refs/heads/main.tar.gz" | tar -xz -C "$TMP"
rm -rf "$DEST"
mkdir -p "$(dirname "$DEST")" "$BIN"
mv "$TMP/skyscope-main" "$DEST"

cat > "$BIN/skyscope" <<EOF
#!/usr/bin/env bash
exec "$PY" "$DEST/skyscope.py" "\$@"
EOF
chmod +x "$BIN/skyscope"

say "Installed to $DEST"
case ":$PATH:" in
  *":$BIN:"*) say "Run it with:  skyscope" ;;
  *) say "Run it with:  $BIN/skyscope   (add $BIN to your PATH to type just 'skyscope')" ;;
esac
