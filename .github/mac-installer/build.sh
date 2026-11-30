#!/bin/bash
# flow — macOS-Installer: .pkg (Panel für alle Adobe-Versionen) + Deinstaller-App in einer .dmg
set -euo pipefail
HERE="$(cd "$(dirname "$0")" && pwd)"
VER="${1:-0.2.0}"
OUT="${2:-$HERE/../../dist}"; WORK="$HERE/../../build-mac"
rm -rf "$WORK"; mkdir -p "$WORK"/{pkgs,dmg} "$OUT"

chmod +x "$HERE/scripts/postinstall"
pkgbuild --root "$HERE/payload" --identifier de.uniquebaby.ubflow.panel --version "$VER" \
  --scripts "$HERE/scripts" --install-location "/Library/Application Support/Adobe/CEP/extensions" \
  --ownership recommended "$WORK/pkgs/flow-Panel.pkg"

sed "s/__VERSION__/$VER/g" "$HERE/distribution.xml" > "$WORK/distribution.xml"
productbuild --distribution "$WORK/distribution.xml" --resources "$HERE/resources" \
  --package-path "$WORK/pkgs" "$WORK/dmg/flow Installer.pkg"

# Deinstaller als kleine App (AppleScript)
osacompile -o "$WORK/dmg/flow deinstallieren.app" "$HERE/uninstall.applescript"
cp "$HERE/../../assets/img/icon-1024.png" "$WORK/icon.png"
ICONSET="$WORK/flow.iconset"; mkdir -p "$ICONSET"
for s in 16 32 64 128 256 512; do sips -z $s $s "$WORK/icon.png" --out "$ICONSET/icon_${s}x${s}.png" >/dev/null; sips -z $((s*2)) $((s*2)) "$WORK/icon.png" --out "$ICONSET/icon_${s}x${s}@2x.png" >/dev/null; done
iconutil -c icns "$ICONSET" -o "$WORK/flow.icns"
cp "$WORK/flow.icns" "$WORK/dmg/flow deinstallieren.app/Contents/Resources/applet.icns"
/usr/libexec/PlistBuddy -c "Set :CFBundleName flow" "$WORK/dmg/flow deinstallieren.app/Contents/Info.plist" || true
codesign --force --deep --sign - --timestamp=none "$WORK/dmg/flow deinstallieren.app"

cp "$HERE/LIES-MICH.txt" "$WORK/dmg/LIES MICH.txt"
rm -f "$OUT/flow-macOS-$VER.dmg"
hdiutil create -volname "flow $VER" -srcfolder "$WORK/dmg" -ov -format UDZO "$OUT/flow-macOS-$VER.dmg"
shasum -a 256 "$OUT/flow-macOS-$VER.dmg" | tee "$OUT/flow-macOS-$VER.dmg.sha256"
