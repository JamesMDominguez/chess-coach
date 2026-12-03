#!/bin/zsh
# Builds "Chess Coach.app" in desktop/build/ (no Xcode needed:
# the Command Line Tools' swiftc is enough).
#   desktop/build.sh
# The app runs the code in ../../app (see ChessCoach.swift), so it
# stays up to date as the code changes; rebuild only when this folder changes.
# The React pages (app/web/dist) are built here once; after that, `npm run dev`
# (rebuilds on save) or `npm run build` keeps them current.
set -e
cd "$(dirname "$0")"
ROOT="$(cd .. && pwd)"
BUILD="$(pwd)/build"
APP="$BUILD/Chess Coach.app"
VERSION="$(git -C "$ROOT" log -1 --format=%cd --date=format:%Y.%m.%d 2>/dev/null || echo 1.0)"

rm -rf "$BUILD" && mkdir -p "$BUILD"

# 0. The React pages (app/web/dist).
[ -d "$ROOT/node_modules" ] || (cd "$ROOT" && npm ci --silent)
(cd "$ROOT" && npm run build --silent)

# 1. The program.
swiftc -O -o "$BUILD/Chess Coach" ChessCoach.swift \
  -framework AppKit -framework WebKit -target arm64-apple-macos14 2>&1 | grep -v "^$" || true
[ -x "$BUILD/Chess Coach" ] || { echo "Build failed"; exit 1; }

# 2. The icon (drawn by make_icon.py, then packed by iconutil).
/usr/bin/python3 make_icon.py "$BUILD/AppIcon.iconset"
iconutil -c icns "$BUILD/AppIcon.iconset" -o "$BUILD/AppIcon.icns"

# 3. The bundle.
rm -rf "$APP"
mkdir -p "$APP/Contents/MacOS" "$APP/Contents/Resources"
cp "$BUILD/Chess Coach" "$APP/Contents/MacOS/"
cp "$BUILD/AppIcon.icns" "$APP/Contents/Resources/"
cp ../app/engine/STOCKFISH-COPYING.txt "$APP/Contents/Resources/" 2>/dev/null || true   # Help › Stockfish Licence
sed "s/__VERSION__/$VERSION/" Info.plist > "$APP/Contents/Info.plist"

# 4. Sign for this Mac (ad hoc). Sharing it with others needs a Developer ID
#    signature and notarization (see README).
codesign --force --sign - "$APP"
echo "Built $APP ($VERSION)"
