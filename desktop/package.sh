#!/bin/zsh
# Builds the shareable Chess Coach: a self-contained app (its own Python, the
# engine, Stockfish and the puzzle data) and a .dmg to share.
#   desktop/package.sh
# Output: desktop/dist/Chess Coach.app and desktop/dist/Chess Coach.dmg.
# (desktop/build.sh is the quick developer build that runs the repo's code.)
#
# The server only needs Python's standard library. Python comes from
# python-build-standalone (the same pinned build as Photo Studio), into
# desktop/vendor/ once: copied from Photo Studio's vendor folder when it's
# there, otherwise downloaded and checked against its published SHA-256.
# The Kokoro voice (app/voice, ~460 MB) is not included: the app then reads
# aloud with the Mac's own voices.
set -e
cd "$(dirname "$0")"
HERE="$(pwd)"
ROOT="$(cd .. && pwd)"
SRC="$ROOT/app"
VENDOR="$HERE/vendor"
DIST="$HERE/dist"
APP="$DIST/Chess Coach.app"
RES="$APP/Contents/Resources"
VERSION="${VERSION:-$(git -C "$ROOT" log -1 --format=%cd --date=format:%Y.%m.%d)}"   # VERSION=… for a second release the same day

PY_TAG=20261009
PY_FILE="cpython-3.12.15+${PY_TAG}-aarch64-apple-darwin-install_only.tar.gz"
PY_SHA=83dcb04777c798bd95f3687acf9ae84b09860272ee6bdfb05be8bcf9447f75b8
PY_URL="https://github.com/astral-sh/python-build-standalone/releases/download/${PY_TAG}/${PY_FILE//+/%2B}"
PHOTO_STUDIO_PY="$HOME/Developer/photo-studio/desktop/vendor/python"

[ -x "$SRC/engine/stockfish" ] || { echo "Missing Stockfish at app/engine/stockfish"; exit 1; }

# 1. Python (once).
mkdir -p "$VENDOR"
if [ ! -x "$VENDOR/python/bin/python3" ]; then
  if [ -x "$PHOTO_STUDIO_PY/bin/python3" ] && "$PHOTO_STUDIO_PY/bin/python3" -c 'import sys; sys.exit(sys.version_info[:2] != (3, 12))'; then
    echo "Copying Python from Photo Studio's vendor folder…"
    cp -R "$PHOTO_STUDIO_PY" "$VENDOR/python"
  else
    echo "Downloading Python ($PY_FILE)…"
    curl -fL --progress-bar -o "$VENDOR/python.tar.gz" "$PY_URL"
    echo "$PY_SHA  $VENDOR/python.tar.gz" | shasum -a 256 -c - >/dev/null || { echo "Python download didn't match its checksum"; rm -f "$VENDOR/python.tar.gz"; exit 1; }
    tar -xzf "$VENDOR/python.tar.gz" -C "$VENDOR"
    rm "$VENDOR/python.tar.gz"
  fi
fi

# 2. The app shell (same program as the developer build).
rm -rf "$DIST" && mkdir -p "$APP/Contents/MacOS" "$RES"
swiftc -O -o "$APP/Contents/MacOS/Chess Coach" ChessCoach.swift -framework AppKit -framework WebKit -target arm64-apple-macos14
mkdir -p "$DIST/icon" && /usr/bin/python3 make_icon.py "$DIST/icon/AppIcon.iconset" && iconutil -c icns "$DIST/icon/AppIcon.iconset" -o "$RES/AppIcon.icns" && rm -rf "$DIST/icon"
sed "s/__VERSION__/$VERSION/" Info.plist > "$APP/Contents/Info.plist"

# 3. Python, standard library only (no pip, numpy or anything else installed into it).
cp -R "$VENDOR/python" "$RES/python"
PYLIB="$RES/python/lib/python3.12"
rm -rf "$PYLIB/test" "$PYLIB/idlelib" "$PYLIB/tkinter" "$PYLIB/turtledemo" "$PYLIB/ensurepip" "$PYLIB/lib2to3" \
       "$RES/python/lib/tcl"* "$RES/python/lib/tk"* "$RES/python/lib/itcl"* "$RES/python/share" "$RES/python/include"
find "$PYLIB/site-packages" -mindepth 1 -maxdepth 1 ! -name README.txt -exec rm -rf {} +
find "$RES/python/bin" \( -type f -o -type l \) ! -name "python3*" -delete
find "$RES/python" -name "__pycache__" -type d -prune -exec rm -rf {} +

# 4. The engine: server, pages, puzzle data, and Stockfish (Apple silicon only, like the Python).
E="$RES/engine"
mkdir -p "$E/engine"
cp "$SRC/server.py" "$E/"
# The React pages are built first (web/dist); their sources stay out of the app.
(cd "$ROOT" && npm ci --silent && npm run build --silent)
cp -R "$SRC/web" "$E/web"
rm -rf "$E/web/react"
mkdir -p "$E/data" && cp "$SRC"/data/*.jsonl "$E/data/"
lipo -thin arm64 "$SRC/engine/stockfish" -output "$E/engine/stockfish" 2>/dev/null || cp "$SRC/engine/stockfish" "$E/engine/stockfish"
chmod +x "$E/engine/stockfish"
cp "$SRC/engine/STOCKFISH-COPYING.txt" "$RES/"
find "$E" -name ".DS_Store" -delete
# Precompile (the bundle must not change once signed).
"$RES/python/bin/python3" -m compileall -q "$E" "$PYLIB"

# The notices, with each licence in full: in the app and the dmg.
{ cat NOTICES.txt
  printf '\n\n========== Python ==========\n\n'; cat "$PYLIB/LICENSE.txt"
  printf '\n\n========== Stockfish (GNU GPL v3) ==========\n\n'; cat "$SRC/engine/STOCKFISH-COPYING.txt"
  printf '\n\n========== shapemorph (MIT) ==========\n\n'; cat licenses/shapemorph-MIT.txt
  printf '\n\n========== eztheme (MIT) ==========\n\n'; cat licenses/eztheme-MIT.txt
  printf '\n\n========== React and React DOM (MIT) ==========\n\n'; cat licenses/react-MIT.txt
  printf '\n\n========== Inter (SIL Open Font License 1.1) ==========\n\n'; cat licenses/inter-OFL.txt
  printf '\n\n========== Newsreader (SIL Open Font License 1.1) ==========\n\n'; cat licenses/newsreader-OFL.txt
} > "$RES/NOTICES.txt"

# 5. Sign every binary inside, then the app. Ad hoc by default (no Apple
# Developer account: other Macs need "Open Anyway", see INSTALL.txt). With
# SIGN_ID="Developer ID Application: …" it's signed for real, with the hardened runtime.
SIGN=(--force --sign -)
[ -n "$SIGN_ID" ] && SIGN=(--force --sign "$SIGN_ID" --options runtime --timestamp)
find "$RES" -type f \( -name "*.so" -o -name "*.dylib" -o -perm +111 \) -print0 | while IFS= read -r -d '' f; do
  file -b "$f" | grep -q "Mach-O" && codesign "${SIGN[@]}" "$f" 2>/dev/null
done
codesign "${SIGN[@]}" "$APP"

# 6. A disk image to share: the app and a shortcut to Applications.
mkdir -p "$DIST/dmg" && cp -R "$APP" "$DIST/dmg/" && ln -s /Applications "$DIST/dmg/Applications"
cp INSTALL.txt "$DIST/dmg/How to install.txt"
cp "$RES/NOTICES.txt" "$DIST/dmg/Third-party notices.txt"
hdiutil create -quiet -volname "Chess Coach" -srcfolder "$DIST/dmg" -ov -format UDZO "$DIST/Chess Coach.dmg"
rm -rf "$DIST/dmg"
if [ -n "$SIGN_ID" ]; then
  codesign --force --sign "$SIGN_ID" --timestamp "$DIST/Chess Coach.dmg"
  if [ -n "$NOTARY_PROFILE" ]; then
    xcrun notarytool submit "$DIST/Chess Coach.dmg" --keychain-profile "$NOTARY_PROFILE" --wait
    xcrun stapler staple "$DIST/Chess Coach.dmg"
  fi
fi
echo "Built $APP ($(du -sh "$APP" | cut -f1)) and $DIST/Chess Coach.dmg ($(du -sh "$DIST/Chess Coach.dmg" | cut -f1)), version $VERSION"
