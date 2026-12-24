# JiggaScout — 0.0.1 Beta 2

Offline-first, flexible FIRST Robotics Competition scouting from Yale Jiggawattz, Team 6344. A separate Android application derived from JiggaGrid v1.1.0's native shell and Bluetooth sync transport. **No connection to JiggaGrid**, no accounts, Google Play, server, internet, or Wi-Fi required. Android 9 (API 28) or later. Beta 2 restores the official Yale Jiggawattz logo in the app header and launcher; scouting logic is unchanged. The competition-specific layout will be customized after the game reveal.

## Workflow

- One lead uses the Central Junction Tablet and scouts one robot. Five other Scout Tablets each scout one of the remaining robots (Red 1–3 / Blue 1–3).
- On the Junction, set an event code and scout name/position. In Event & forms, customize the game form using count, yes/no, choice, and text fields grouped by Auto, Teleop, Endgame, or General. The generic template is an example, not official game scoring.
- Optionally enter the six-team lineup for each match; otherwise scouts enter team numbers manually. Use the same event code and exact match label across all six devices.
- Pair the five scout devices to the Junction in Android Bluetooth settings. In Sync Settings choose Central Junction, approve up to five paired Scout Tablets, and Start Junction. On each other tablet choose Scout Tablet, choose the Junction, and optionally enable auto-sync. Keep JiggaScout open; sync operates in the foreground. Only enable where event rules permit.
- Sync the form and lineup before each round, particularly after changing the game form. Every device can save observations offline. Tap Sync or let auto-sync send changes to the Junction when nearby. The Junction accepts one authenticated RFCOMM connection at a time. It also distributes saved data back to scouts, so independent edits converge on reconnection.
- Junction results shows six-slot coverage, details, team filters, and observed numeric averages grouped by form version. Missing answers are distinct from zero and No. Review the six-slot lineup and team numbers before relying on the results. Export CSV for spreadsheet analysis (one row per field per observation) or JSON backup using the Android toolbar.
- Conflicting edits to the same event/match/slot or form/lineup require manual review. No silent last-write-wins. Deleted records retain history. A restore replaces records but does not copy the backup device identity; review data before syncing after restore.

**Beta limitations:** six-device merge and scheduler simulations are tested; real five-spoke throughput, field range and stock Fire OS behavior have not been verified. Keep the lead's device and each scout's app open; avoid changing a form during a match. Results show saved records, not proof of recent contact. The app is not official event or safety equipment. Verify applicable FIRST rules before competition use; do not use team Wi-Fi networks or interfere with field systems.

## Build

Requires Android SDK platform 36 and build-tools 36.0.0, JDK 17 or Eclipse ECJ, zip, and Node 18+ for tests. No npm dependencies. Use your own private signing key.

```sh
node --test tests/model.test.js
bash android/test-sync-cadence.sh
export ANDROID_JAR=/path/to/android.jar
export BUILD_TOOLS=/path/to/build-tools
export SCOUT_KEYSTORE=/private/path/to/jiggascout.jks
export SCOUT_KEYSTORE_PASS=your-private-password
bash android/build.sh
```

The APK output is in android/output. Never commit signing keys/passwords. Use the same key for future updates; the JiggaScout package is org.team6344.jiggascout and has its own service UUID.

## License
GPL-3.0-only, without warranty. See [LICENSE](LICENSE) and [NOTICE.md](NOTICE.md). Original upstream PitBeacon by Nathan Rodriguez-Alvarado and contributors; JiggaGrid native shell from Team 6344. Team artwork is not a grant of trademark rights. Matching unminified source is provided here.

For optional UI checks, use test-only LinkeDOM (`NODE_PATH=/path/to/node_modules node tests/dom.smoke.cjs`) or Playwright/Chromium with the local www directory served on port 8766 (`node tests/ui.smoke.cjs`). These are not app runtime dependencies.
