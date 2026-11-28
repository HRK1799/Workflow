# Quran Recite (iOS)

A minimal SwiftUI app on Quran Lab's TajweedFormer SDK (`tajweedformer-apple` 4.0.5). The SDK runs the model on the
device and reports what it heard; this screen shows that output and judges nothing.

## Set up

1. `brew install xcodegen`, then in this folder: `cp Config/Secrets.example.xcconfig Config/Secrets.xcconfig` (if it is
   not there yet) and put your Quran Lab app key in it as `QURANLAB_KEY`. The file is git-ignored: never commit it.
2. `xcodegen generate`, then open `QuranRecite.xcodeproj`, pick your team under Signing & Capabilities
   (App Attest is already on).

Requires Xcode 16+, iOS 15+, Apple silicon (arm64 device or arm64 Simulator).

## Run a sample clip with no microphone (debug builds)

```sh
xcodebuild -scheme QuranRecite -destination 'platform=iOS Simulator,name=<a device from xcrun simctl list>' build
xcrun simctl boot "<device>"
xcrun simctl install booted <path to the built QuranRecite.app>
xcrun simctl launch --console-pty booted io.github.hrk1799.QuranRecite -QuranLabSample YES
```

The console prints `QuranLabSample heard (...)` and `QuranLabDiagnose: {...}`. The Simulator needs a Quran Lab
**development** key (the production key only serves real, App Attest–verified devices).

## Try your own voice

Run on an iPhone, tap **Recite** and recite an ayah. The take ends after 1.5 s of silence or on **Stop**.
