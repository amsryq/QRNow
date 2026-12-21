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
    "$tools/zipalign" -P 16 -f 4 "$work/new.apk" "$work/aligned.apk"
    "$tools/apksigner" sign --ks android/app/debug.keystore --ks-key-alias androiddebugkey \
      --ks-pass pass:android --key-pass pass:android --out "$apk" "$work/aligned.apk"
    ;;
  verify)
    "$tools/zipalign" -c -P 16 4 "$apk"
    "$tools/apksigner" verify --print-certs "$apk"
    unzip -p "$apk" "$bundle" | cmp - "$work/$bundle"
    ;;
  *) exit 2 ;;
esac
