# Drift Music for Android

A small native shell around the same site. The music, the styles and the interface are the code in
[`src/`](../src/), so there is nothing to write twice. All sounds are inside the app, and it has no
internet permission.

| File | Job |
|---|---|
| [`MainActivity.kt`](app/src/main/kotlin/com/ujjawalsaini/driftmusic/MainActivity.kt) | Shows the built site from the app's own files; back button, theme, sharing, links |
| [`PlaybackService.kt`](app/src/main/kotlin/com/ujjawalsaini/driftmusic/PlaybackService.kt) | Keeps the music playing with the screen off; media controls, headphones |
| [`src/lib/shell.ts`](../src/lib/shell.ts) | The few calls between the site and the shell |

## Build

Needs Node.js 22.12, JDK 17 and the Android SDK (`ANDROID_HOME`).

```sh
npm install
npm run android   # builds the site, then android/app/build/outputs/apk/debug/app-debug.apk
```

For a release, run `npm run build`, then `./gradlew assembleRelease` in this folder. It is signed if
`~/.config/driftmusic/keystore.properties` exists, with `storeFile`, `storePassword`, `keyAlias` and
`keyPassword`. Never put the key or that file in the repository.

## Release

1. Raise `versionCode` and `versionName` in `app/build.gradle.kts`.
2. Build the release as above and name the file `driftmusic-X.Y.Z.apk`.
3. `gh release create vX.Y.Z driftmusic-X.Y.Z.apk`. Keep one APK per release, for Obtainium.
4. The `F-Droid` workflow passes it on to the F-Droid repository, which accepts only this app's key.
   Without the `FDROID_DISPATCH_TOKEN` secret, start the publish there by hand.

## Do not change

- The address `appassets.androidplatform.net` in `MainActivity.kt`: saved tunes belong to it.
- The application id, once published: Android would treat it as a different app.
