#!/bin/bash
# Build a device IPA for subsequent Apple signing, never a simulator or a fake-signed app.
set -euo pipefail
cd "$(dirname "$0")/.."
root=$PWD
[[ $(uname -s) == Darwin ]] || { echo 'iOS packaging requires macOS and Xcode.' >&2; exit 1; }
export CLIENT_VERSION=$(node -p "require('./apps/desktop/package.json').version")
[[ $CLIENT_VERSION =~ ^[0-9]+\.[0-9]+\.[0-9]+(\.[0-9]+)?$ ]]
version=$CLIENT_VERSION
# Apple takes three numbers for the version of an app: the fourth of ours leads the build number.
IFS=. read -r major minor patch ours <<< "$version"
export CLIENT_VERSION="$major.$minor.$patch"
build=${GITHUB_RUN_NUMBER:-1}
[[ $build =~ ^[1-9][0-9]*$ ]]
build="${ours:-0}.$build"
out="$root/artifacts/ios"
mkdir -p "$out"
work=$(mktemp -d "$out/build.XXXXXXXX")
trap 'rm -rf "$work"' EXIT
xcrun swiftc apps/ios/CCTUN/{Workspace,Console,CertificateTrustManager}.swift apps/ios/tests/main.swift -o "$work/test-workspace"
"$work/test-workspace"
# Use the same verified universal XcodeGen archive locally and on hosted runners.
tool="$root/.tools/ios/xcodegen.zip"
sha=85a9fc411a8d0c1679093b9cd56f6cc4d6b360758eb8a0819cc730e10730f63b
if [[ ! -f $tool ]]; then
  mkdir -p "$(dirname "$tool")"
  curl --fail --location --retry 3 --proto '=https' \
    https://github.com/yonaskolb/XcodeGen/releases/download/2.49.1/xcodegen.zip -o "$work/tool.zip"
  echo "$sha  $work/tool.zip" | shasum -a 256 -c -
  mv "$work/tool.zip" "$tool"
fi
echo "$sha  $tool" | shasum -a 256 -c -
unzip -q "$tool" -d "$work"
(cd apps/ios && "$work/xcodegen/bin/xcodegen" generate)
if [[ ${1:-} == --project-only ]]; then exit 0; fi
xcodebuild -quiet -project apps/ios/CCTUN.xcodeproj -scheme CCTUN \
  -configuration Release -destination 'generic/platform=iOS' -sdk iphoneos \
  -derivedDataPath "$root/apps/ios/build" ARCHS=arm64 ONLY_ACTIVE_ARCH=NO \
  CURRENT_PROJECT_VERSION="$build" CODE_SIGNING_ALLOWED=NO CODE_SIGNING_REQUIRED=NO build
app="$root/apps/ios/build/Build/Products/Release-iphoneos/CCTUN.app"
plist="$app/Info.plist"
check() { [[ $(/usr/libexec/PlistBuddy -c "Print :$1" "$plist") == "$2" ]] || { echo "Unexpected $1" >&2; exit 1; }; }
check CFBundleShortVersionString "$CLIENT_VERSION"
check CFBundleVersion "$build"
check CFBundleIdentifier info.ipest.cctunnel
check CFBundleSupportedPlatforms:0 iPhoneOS
check MinimumOSVersion 16.0
xcrun lipo "$app/CCTUN" -verify_arch arm64
test -s "$app/Assets.car" && test -s "$app/LICENSE.txt" || exit 1
test ! -e "$app/embedded.mobileprovision"
ipa="CCTUN-$version-ios-arm64.ipa"
mkdir "$work/Payload"
ditto "$app" "$work/Payload/CCTUN.app"
(cd "$work" && zip -qry "$ipa" Payload && unzip -tq "$ipa" && shasum -a 256 "$ipa" > "$ipa.sha256")
mv "$work/$ipa" "$work/$ipa.sha256" "$out/"
echo "Unsigned device IPA (requires Apple signing): $out/$ipa"
