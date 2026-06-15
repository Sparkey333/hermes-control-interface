#!/bin/bash
# ============================================================
#  package-mac.command  —  RUN THIS ON YOUR MAC
# ------------------------------------------------------------
#  Wraps the offline HTML app into a minimal .app bundle and
#  builds a .dmg on your Desktop. Double-clickable: it opens
#  the roadmap in your default browser.
#
#  Usage:
#     chmod +x package-mac.command
#     ./package-mac.command
#
#  This is macOS-only (needs `hdiutil`, which ships with macOS).
# ============================================================
set -euo pipefail

APP_NAME="Ready Player Roadmap"
HERE="$(cd "$(dirname "$0")" && pwd)"
BUILD="$(mktemp -d)"
APP="$BUILD/$APP_NAME.app"
DESKTOP="$HOME/Desktop"
DMG="$DESKTOP/Ready Player Roadmap.dmg"

if [[ "$(uname)" != "Darwin" ]]; then
  echo "✗ This script must run on macOS (needs hdiutil)."
  exit 1
fi

echo "▸ Building $APP_NAME.app ..."
mkdir -p "$APP/Contents/MacOS" "$APP/Contents/Resources"

# Copy every HTML file (and README) next to this script into the bundle.
cp "$HERE"/*.html "$APP/Contents/Resources/" 2>/dev/null || true
[[ -f "$HERE/README.md" ]] && cp "$HERE/README.md" "$APP/Contents/Resources/" || true

# Launcher: opens the roadmap in the default browser.
cat > "$APP/Contents/MacOS/launch" <<'LAUNCH'
#!/bin/bash
DIR="$(cd "$(dirname "$0")/../Resources" && pwd)"
open "$DIR/index.html"
LAUNCH
chmod +x "$APP/Contents/MacOS/launch"

# Minimal Info.plist.
cat > "$APP/Contents/Info.plist" <<'PLIST'
<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
  <key>CFBundleName</key><string>Ready Player Roadmap</string>
  <key>CFBundleDisplayName</key><string>Ready Player Roadmap</string>
  <key>CFBundleIdentifier</key><string>com.oasis.roadmap</string>
  <key>CFBundleVersion</key><string>1.0</string>
  <key>CFBundleShortVersionString</key><string>1.0</string>
  <key>CFBundlePackageType</key><string>APPL</string>
  <key>CFBundleExecutable</key><string>launch</string>
  <key>LSMinimumSystemVersion</key><string>10.13</string>
  <key>NSHighResolutionCapable</key><true/>
</dict>
</plist>
PLIST

echo "▸ Building DMG on your Desktop ..."
rm -f "$DMG"
hdiutil create -volname "$APP_NAME" -srcfolder "$APP" -ov -format UDZO "$DMG" >/dev/null

rm -rf "$BUILD"
echo "✓ Done.  Created: $DMG"
echo "  Open it, drag the app out, double-click to launch the roadmap."
