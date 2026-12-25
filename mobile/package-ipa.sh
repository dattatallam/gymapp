#!/bin/bash
set -euo pipefail
cd "$(dirname "$0")"
work=$(mktemp -d)
trap 'rm -rf "$work"' EXIT
xcodebuild -project ios/App/App.xcodeproj -scheme App -configuration Release \
  -derivedDataPath "$work/Derived" -sdk iphoneos -destination 'generic/platform=iOS' \
  ARCHS=arm64 ONLY_ACTIVE_ARCH=NO CODE_SIGNING_ALLOWED=NO CODE_SIGNING_REQUIRED=NO \
  CODE_SIGN_IDENTITY="" build
app="$work/Derived/Build/Products/Release-iphoneos/App.app"
plutil -lint "$app/Info.plist"
value() { /usr/libexec/PlistBuddy -c "Print :$1" "$app/Info.plist"; }
test "$(value CFBundleIdentifier)" = com.dattatallam.gymapp
test "$(value CFBundleSupportedPlatforms:0)" = iPhoneOS
test "$(value DTPlatformName)" = iphoneos
exe="$app/$(value CFBundleExecutable)"
lipo "$exe" -verify_arch arm64
xcrun vtool -show-build "$exe" | grep -Ei 'platform[[:space:]]+IOS[[:space:]]*$'
test ! -f "$app/embedded.mobileprovision"
test ! -d "$app/_CodeSignature"
for asset in public/index.html public/app.js public/app.css Assets.car; do test -s "$app/$asset"; done
mkdir "$work/Payload"
ditto "$app" "$work/Payload/App.app"
(cd "$work" && /usr/bin/zip -qry Stillroom.ipa Payload)
unzip -tq "$work/Stillroom.ipa"
mkdir -p dist
cp "$work/Stillroom.ipa" dist/Stillroom.ipa
shasum -a 256 dist/Stillroom.ipa
