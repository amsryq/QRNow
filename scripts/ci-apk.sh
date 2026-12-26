#!/usr/bin/env bash
# Ubuntu CI only. Keep these flags in sync with React Native's BundleHermesCTask.
set -euo pipefail
base="$RUNNER_TEMP/native"
work="$RUNNER_TEMP/rebundle"
apk=android/app/build/outputs/apk/release/app-release.apk
tools="$ANDROID_HOME/build-tools/37.0.0"
bundle=assets/index.android.bundle

case "$1" in
  bundle)
    mkdir -p "$work/assets" "$work/res"
    node node_modules/react-native/cli.js bundle --platform android --dev false \
      --reset-cache --entry-file index.js --minify false \
      --bundle-output "$work/index.android.bundle" --assets-dest "$work/res" \
      --sourcemap-output "$work/index.android.bundle.packager.map"
    node_modules/hermes-compiler/hermesc/linux64-bin/hermesc -w -emit-binary \
      -max-diagnostic-width=80 -out "$work/$bundle" "$work/index.android.bundle" \
      -O -output-source-map
    # Only ordinary JS/TS edits can reuse a base. Include all Codegen inputs
    # and actual Metro resources (even a changed import can change these).
    {
      git ls-files -s -- . ':!index.js' ':!src/*.ts' ':!src/*.tsx'
      git ls-files -s -- src/platform
      (cd "$work/res" && find . -type f -print0 | sort -z | xargs -0 -r sha256sum)
    } | sha256sum | awk '{print "key=arm64-apk-v1-" $1}' >> "$GITHUB_OUTPUT"
    ;;
  seed)
    # Fail closed if the standalone bundler ever diverges from Gradle.
    diff -qr android/app/build/generated/res/react/release "$work/res"
    unzip -p "$apk" "$bundle" | cmp - "$work/$bundle"
    mkdir -p "$base"
    cp "$apk" "$base/base.apk"
    ;;
  package)
    mkdir -p "$(dirname "$apk")"
    cp "$base/base.apk" "$work/new.apk"
    (
      cd "$work"
      zip -qd new.apk "$bundle" 'META-INF/*.SF' 'META-INF/*.RSA' 'META-INF/MANIFEST.MF'
      zip -q0 new.apk "$bundle"
    )
    mv "$work/new.apk" "$apk"
    ;;
  sign)
    unzip -p "$apk" AndroidManifest.xml > "$work/AndroidManifest.xml"
    python3 scripts/version-manifest.py "$work/AndroidManifest.xml" "$VERSION" "$CODE"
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
    unzip -p "$apk" "$bundle" | cmp - "$work/$bundle"
    ;;
  *) exit 2 ;;
esac
