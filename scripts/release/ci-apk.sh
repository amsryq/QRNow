#!/usr/bin/env bash
set -euo pipefail
work="$RUNNER_TEMP/rebundle"
apk=android/app/build/outputs/apk/release/app-release.apk
tools="$ANDROID_HOME/build-tools/37.0.0"
bundle=assets/main.js
mkdir -p "$work"

case "$1" in
  sign)
    unzip -p "$apk" AndroidManifest.xml > "$work/AndroidManifest.xml"
    python3 scripts/release/version-manifest.py "$work/AndroidManifest.xml" "$VERSION" "$CODE"
    zip -qd "$apk" AndroidManifest.xml 'META-INF/*.SF' 'META-INF/*.RSA' 'META-INF/MANIFEST.MF'
    zip -qj "$apk" "$work/AndroidManifest.xml"
    "$tools/zipalign" -P 16 -f 4 "$apk" "$work/aligned.apk"
    umask 077
    trap 'rm -f "$work/key.p12"' EXIT
    printf %s "$QRNOW_KEYSTORE" | base64 -d > "$work/key.p12"
    "$tools/apksigner" sign --ks "$work/key.p12" --ks-key-alias qrnow \
      --ks-pass env:QRNOW_PASSWORD --out "$apk" "$work/aligned.apk"
    ;;
  verify)
    "$tools/zipalign" -c -P 16 4 "$apk"
    "$tools/apksigner" verify --print-certs "$apk" > "$work/certs"
    # Build Tools labels vary by signature scheme, but the digest is stable.
    digest=$(awk '/certificate SHA-256 digest:/ {print $NF}' "$work/certs" | sort -u)
    if [[ "$digest" != bcbf5569c259582094e3b4a76ac87c9d081424a9d8c9f99b0290af5a4897897c ]]; then
      echo "Unexpected release certificate: $digest" >&2
      exit 1
    fi
    "$tools/aapt2" dump badging "$apk" > "$work/badging"
    grep -F "package: name='dev.amsryq.qrnow' versionCode='$CODE' versionName='$VERSION'" "$work/badging"
    unzip -p "$apk" "$bundle" > "$work/main.hbc"
    test -s "$work/main.hbc"
    grep -F "native-code: 'arm64-v8a'" "$work/badging"
    ;;
  *) exit 2 ;;
esac
