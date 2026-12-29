<div align="center">

<img src="docs/media/yale-jiggawattz.png" width="320" alt="Yale Jiggawattz — FRC Team 6344">

# ⚡ JiggaScout

**One robot. One observer. One confirmed report.**

Offline-first FRC match scouting, built by **Yale Jiggawattz · Team 6344**.

[Download JiggaScout 1.0.0](https://github.com/Team6344/JiggaScout/releases/tag/v1.0.0) ·
[Visual workflow](docs/SCREENSHOTS.md) ·
[Scout guide](docs/SCOUT.md) ·
[Junction guide](docs/MENTOR-JUNCTION.md) ·
[Report a problem](https://github.com/Team6344/JiggaScout/issues)

</div>

## First, credit where it's due

JiggaScout builds on the native Android work in [JiggaGrid](https://github.com/Team6344/Jiggawattz-Pit-Command) and ultimately **[PitBeacon](https://github.com/NateRodAlv/PitBeacon)** by **[Nathan Rodriguez-Alvarado](https://github.com/NateRodAlv)** and contributors. Thank you, Nate, for sharing the original open-source foundation with the FRC community. JiggaScout is GPL-3.0-only.

**First stable 1.0.0 release for supervised student replay training.** The team mentor approved the tested shift-by-shift build on December 28, 2026 and later reported four hours of intermittent physical use without disconnecting. The target is a Jan 4, 2027 practice session using the completed 2026 REBUILT season. No 2027 game configuration is included. Competition readiness and physical six-tablet endurance still need separate validation.

## See the stable app in action

[**Visual workflow: Junction and Scout Tablets**](docs/SCREENSHOTS.md) — setup, form, required observations, submit, six-station receipt dashboard, return/correct/resubmit, team results, and next match.

| Junction (mentor + Red 1 scout) | Scout Tablet |
| :---: | :---: |
| [![Junction match dashboard, all six reports received](docs/media/v1.0.0/13-junction-six-confirmed.webp)](docs/SCREENSHOTS.md#3-submit-and-confirm) | [![Scout observation with completed Auto fields](docs/media/v1.0.0/07-auto-recorded.webp)](docs/SCREENSHOTS.md#2-observe-the-assigned-robot) |

These are actual **1.0.0 web-view UI captures** using a synthetic event and fictional observations. Bluetooth status is simulated; the Android native controls are not shown. The screenshots show the original stable header, not the later Lab interface.

## Get started

1. Install the [production 1.0.0 APK](https://github.com/Team6344/JiggaScout/releases/tag/v1.0.0) on each Android 9+ tablet. Keep Lab separate.
2. Pair tablets in Android. In **Sync Settings**, configure one Central Junction, approve the participating Scouts and start the Junction; each Scout chooses the paired Junction and enables Auto sync for training.
3. On each tablet open **Event & forms**, enter the same event code and a training alias. Junction owns Red 1. Assign Red 2, Red 3, Blue 1, Blue 2 and Blue 3 to the five Scouts.
4. On Junction verify the default REBUILT shift-by-shift form, save any intended form customization before scouting, and import a CSV/JSON lineup schedule.
5. On Junction open **Scout match → Activate match**. Each connected tablet follows its assigned robot automatically.
6. Each Scout records every required field, submits and waits for the Junction's receipt. Junction can review, return for correction and advance to the next match.

| Match status | Meaning |
| --- | --- |
| Neutral | Active match has not started. |
| Orange | Observation work or receipt pending, including returned reports. |
| Blue (Junction) | Junction's own report confirmed; one or more stations outstanding. |
| Green | Scout's exact report accepted, or all six reports confirmed on Junction. |

Within the form, green cards mean recorded and red cards mean missed required fields after a submission attempt. **Zero**, **No**, and **Not observed** are distinct.

## Release features

- One Central Junction (Red 1) plus five Scout Tablets, each watching one robot; paired Bluetooth Classic, offline locally durable records, no internet/Google Play/Wi-Fi needed.
- New Junction events automatically receive a default **2026 REBUILT · Student training (by shift)** form with 18 approachable observations. Seven separate estimated active-hub fuel counters (AUTO, transition, Shifts 1–4, endgame) have ±1, ±5, ±10 controls. Observe zero, No, and Not observed distinctly; confidence, crossing, scoring runs, feeding, pickup, climb, defense and reliability help scouting without pretending to calculate official points.
- Existing explicit and implicit historical forms are preserved, including the legacy shift-by-shift and simplified combined-TELEOP REBUILT practice templates, Generic and REEFSCAPE. Junction can customize labels, phases, field types, choices, guidance and batch controls. Saved records carry original form version.
- Schedule JSON/CSV import, exact per-report Junction receipts, returned-report correction/resubmit, next-match progression, summaries by team/metric/form version, JSON backup and CSV exports.
- Persistent, delta-first Bluetooth and full reconnect/manual recovery remain as in Beta 10, including 2/4/8/15-second listener retries and per-peer byte diagnostics. Idle screen dimming remains optional.
- 27 model tests, 113 native assertions, two six-browser scenarios and five layouts passed. The mentor reported four hours of two-tablet use without disconnecting; full physical six-tablet validation, throughput/range and event radio-rule clearance remain pending before competition.

## Training materials

- [Scout quick-start](docs/SCOUT.md) · [Mentor / Junction setup and operation](docs/MENTOR-JUNCTION.md) · [Visual workflow](docs/SCREENSHOTS.md)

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

## Development and license

Stable and Lab are separate Android packages and version lines; do not mix them in a scouting session. The [development branch](https://github.com/Team6344/JiggaScout/tree/development) follows Lab; [releases](https://github.com/Team6344/JiggaScout/releases) distinguishes stable production release from prereleases. This landing-page documentation does not change the original 1.0.0 APK or source ZIP.

See [LICENSE](LICENSE) and [NOTICE.md](NOTICE.md). FIRST trademarks identify historical games; no official endorsement implied.

Companion tools: [JiggaGrid](https://github.com/Team6344/Jiggawattz-Pit-Command) (pit coordination) and [JiggaPlan](https://github.com/Team6344/JiggaPlan) (local season planning).
