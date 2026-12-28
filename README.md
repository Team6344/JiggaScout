# JiggaScout 1.0.0 · REBUILT student-training release

Offline-first FRC match scouting by Yale Jiggawattz, Team 6344. Built on the native Android work in JiggaGrid and ultimately [PitBeacon](https://github.com/NateRodAlv/PitBeacon) by Nathan Rodriguez-Alvarado and contributors. GPL-3.0-only.

**First stable 1.0.0 release for supervised student replay training.** The team mentor reported the tested shift-by-shift build working well and approved this release on December 28, 2026. The target is a Jan 4, 2027 practice session using the completed 2026 REBUILT season. No 2027 game configuration is included. Competition readiness and physical six-tablet endurance still need separate validation.

## Release features

- One Central Junction (Red 1) plus five Scout Tablets, each watching one robot; paired Bluetooth Classic, offline locally durable records, no internet/Google Play/Wi-Fi needed.
- New Junction events automatically receive a default **2026 REBUILT · Student training (by shift)** form with 18 approachable observations. Seven separate estimated active-hub fuel counters (AUTO, transition, Shifts 1–4, endgame) have ±1, ±5, ±10 controls. Observe zero, No, and Not observed distinctly; confidence, crossing, scoring runs, feeding, pickup, climb, defense and reliability help scouting without pretending to calculate official points.
- Existing explicit and implicit historical forms are preserved, including the legacy shift-by-shift and simplified combined-TELEOP REBUILT practice templates, Generic and REEFSCAPE. Junction can customize labels, phases, field types, choices, guidance and batch controls. Saved records carry original form version.
- Schedule JSON/CSV import, exact per-report Junction receipts, returned-report correction/resubmit, next-match progression, summaries by team/metric/form version, JSON backup and CSV exports.
- Persistent, delta-first Bluetooth and full reconnect/manual recovery remain as in Beta 10, including 2/4/8/15-second listener retries and per-peer byte diagnostics. Idle screen dimming remains optional.
- 27 model tests, 113 native assertions, two six-browser scenarios and five layouts passed. The mentor reported physical use working; full physical six-tablet validation, throughput/range and event radio-rule clearance remain pending before competition.

## Training materials

- [Printable Scout and Mentor/Junction quick guides](https://github.com/Team6344/JiggaScout/releases/download/v1.0.0/JiggaScout-1.0-REBUILT-Shift-Training-Quick-Guides.pdf)
- [Belleville Q1/Q8/Q16 lineup CSV](https://github.com/Team6344/JiggaScout/releases/download/v1.0.0/JiggaScout-REBUILT-Belleville-Practice-Lineups.csv). Official station order from [Team 6344's 2026 event page](https://frc-events.firstinspires.org/2026/team/6344); no fabricated match results or robot observation data.
- [REBUILT reusable shift-by-shift student-training form](https://github.com/Team6344/JiggaScout/releases/download/v1.0.0/JiggaScout-REBUILT-2026-Shift-Student-Training-form.json)
- [Exact corresponding source ZIP](https://github.com/Team6344/JiggaScout/releases/download/v1.0.0/JiggaScout-1.0.0-source.zip) contains the modular forms reference, acceptance checklist, architecture, source code, test suite and full licensing notices.

The student form is independently authored and references the [2026 final TU22 game manual, §6.4–6.5](https://firstfrc.blob.core.windows.net/frc2026/Manual/2026GameManual.pdf) and [official game overview](https://www.firstinspires.org/hubfs/web/volunteer/frc/2026-rebuilt-game-overview.pdf?hsLang=en). It deliberately avoids official point/RP calculations; visual robot estimates are not the official alliance sensor/referee score.

## Install

The released build is version 1.0.0, versionCode 10001. Download the [signed APK](https://github.com/Team6344/JiggaScout/releases/download/v1.0.0/JiggaScout-1.0.0.apk) and [SHA-256 checksums](https://github.com/Team6344/JiggaScout/releases/download/v1.0.0/SHA256SUMS.txt). The production package is `org.team6344.jiggascout` (separate from `org.team6344.jiggascout.lab`). Both can be installed independently and neither can sync with the other. Start with fresh practice data; there is no automatic Lab migration. The app's default setup does not pre-fill student names or observations. Export any useful existing records first.

    adb install JiggaScout-1.0.0.apk

If an old production-package 0.0.1 Beta 2 installation used the lost prior key, Android may reject installation. **Do not uninstall Lab.** Export and verify any useful data before a deliberate removal of the old production app; that removal deletes its local data/settings. A Beta 9/10 Lab installation can remain alongside 1.0. Future compatible production updates can use `adb install -r`.

Signing certificate SHA-256 `1924f2adfd282fdc92f53130cd25e80e01eec8637c961affad0c5be4652729a4` (the backed-up Beta 9/10 Scout identity). No private key or password in source/releases.

## Build and validate

Android 9/API 28 minimum, SDK platform 36 and build-tools 36.0.0, Node 18+, JDK 17+ or ECJ. No app npm dependencies, no runtime network requests.

    node --test tests/model.test.js
    bash android/test-sync-cadence.sh

Run optional six-browser suites with Playwright installed in a test-only directory: `node tests/ui.smoke.cjs`, `node tests/rebuilt.training.smoke.cjs`.

Set `ANDROID_JAR`, `BUILD_TOOLS`, `SCOUT_KEYSTORE`, `SCOUT_KEYSTORE_PASS` in the build environment; keep signing secrets private. `SCOUT_LAB_BUILD=0 bash android/build.sh` creates the production-package APK. The stable-version build guard rejects packaging it as Lab. The 1.0.0 release promotes the exact tested APK and corresponding source archive without a rebuild; filenames alone were changed. The original source archive preserves the candidate-era documentation and build bytes for reproducibility. Follow its physical acceptance checks before wider competition use.

See [LICENSE](LICENSE) and [NOTICE.md](NOTICE.md). FIRST trademarks identify historical games; no official endorsement implied.
