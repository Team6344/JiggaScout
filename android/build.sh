#!/usr/bin/env bash
# Build an offline Android APK from the bundled JiggaScout web assets.
# Prerequisites: Node.js, JDK 17+, Android SDK platform 36 and build-tools 36.0.0.
set -euo pipefail
cd "$(dirname "$0")/.."
version="$(sed -n 's/.*android:versionName="\([^"]*\)".*/\1/p' android/AndroidManifest.xml)"
if [[ ! "$version" =~ ^[0-9]+\.[0-9]+\.[0-9]+(-(beta|rc|dev)\.[0-9]+)?$ ]]; then
  echo "Invalid release version: $version" >&2; exit 1
fi
if [[ "$version" == *-* && "${SCOUT_LAB_BUILD:-0}" != 1 ]]; then
  echo "Refusing to install a prerelease into the production package. Use SCOUT_LAB_BUILD=1." >&2; exit 1
fi
if [[ "$version" != *-* && "${SCOUT_LAB_BUILD:-0}" == 1 ]]; then
  echo "Lab requires an explicit prerelease version." >&2; exit 1
fi
: "${ANDROID_JAR:?Set ANDROID_JAR to your SDK platform android.jar}"
: "${BUILD_TOOLS:?Set BUILD_TOOLS to your SDK build-tools directory}"
: "${SCOUT_KEYSTORE:?Set SCOUT_KEYSTORE to a private signing keystore}"
: "${SCOUT_KEYSTORE_PASS:?Set SCOUT_KEYSTORE_PASS}"
: "${SCOUT_KEY_ALIAS:=jiggascout}"
export SCOUT_KEYSTORE_PASS
work="$(mktemp -d)"
trap 'rm -rf "$work"' EXIT
mkdir -p "$work/classes" "$work/dex" "$work/assets/www" android/output
manifest=android/AndroidManifest.xml
output="android/output/JiggaScout-$version.apk"
if [[ "${SCOUT_LAB_BUILD:-0}" == 1 ]]; then
  case "$version" in
    *-rc.*) label="JiggaScout Lab RC";;
    *-dev.*) label="JiggaScout Lab DEV";;
    *) label="JiggaScout Lab BETA";;
  esac
  sed "s/package=\"org.team6344.jiggascout\"/package=\"org.team6344.jiggascout.lab\"/; s/android:label=\"JiggaScout\"/android:label=\"$label\"/; s/android:name=\".MainActivity\"/android:name=\"org.team6344.jiggascout.MainActivity\"/" "$manifest" > "$work/lab-manifest.xml"
  manifest="$work/lab-manifest.xml"
  output="android/output/JiggaScout-Lab-$version.apk"
fi
cp -a www/. "$work/assets/www/"
printf 'window.JiggaScoutVersion="%s";\n' "$version" > "$work/assets/www/version.js"
cp LICENSE NOTICE.md "$work/assets/www/"
# The production artwork stays unchanged; only explicitly isolated Lab builds get the LAB band.
cp -a android/res "$work/res"
if [[ "${SCOUT_LAB_BUILD:-0}" == 1 ]]; then
  cp -a android/lab-res/. "$work/res/"
fi
"$BUILD_TOOLS/aapt2" compile --dir "$work/res" -o "$work/res.zip"
"$BUILD_TOOLS/aapt2" link -I "$ANDROID_JAR" --manifest "$manifest" -A "$work/assets" -o "$work/unsigned.apk" "$work/res.zip"
find android/src -name '*.java' > "$work/sources.txt"
if command -v javac >/dev/null; then
  javac -source 8 -target 8 -classpath "$ANDROID_JAR" -d "$work/classes" @"$work/sources.txt"
else
  : "${ECJ_JAR:?Install a JDK or set ECJ_JAR to an Eclipse Java Compiler jar}"
  java -jar "$ECJ_JAR" -source 8 -target 8 -classpath "$ANDROID_JAR" -d "$work/classes" @"$work/sources.txt"
fi
(cd "$work/classes" && zip -qr "$work/classes.jar" .)
"$BUILD_TOOLS/d8" --min-api 28 --lib "$ANDROID_JAR" --output "$work/dex" "$work/classes.jar"
(cd "$work/dex" && zip -q "$work/unsigned.apk" classes.dex)
"$BUILD_TOOLS/zipalign" -f -p 4 "$work/unsigned.apk" "$work/aligned.apk"
"$BUILD_TOOLS/apksigner" sign --v2-signing-enabled true --v3-signing-enabled true --ks "$SCOUT_KEYSTORE" --ks-key-alias "$SCOUT_KEY_ALIAS" --ks-pass env:SCOUT_KEYSTORE_PASS --key-pass env:SCOUT_KEYSTORE_PASS --out "$output" "$work/aligned.apk"
"$BUILD_TOOLS/apksigner" verify --verbose --print-certs "$output"
