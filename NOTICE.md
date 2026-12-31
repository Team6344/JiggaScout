# JiggaScout — copyright, provenance and GPL notice

SPDX-License-Identifier: GPL-3.0-only. Distributed under GNU GPL version 3 only, without warranty.

Original work: PitBeacon, Nathan Rodriguez-Alvarado (NateRodAlv) and contributors, 2026, https://github.com/NateRodAlv/PitBeacon. JiggaGrid (Jiggawattz Pit Command) modifications by Yale Jiggawattz / FIRST Robotics Competition Team 6344 contributors, 2026, https://github.com/Team6344/Jiggawattz-Pit-Command. The original repository and its history are preserved there. Original PitBeacon baseline 83bf204e9842018300632a87f7d53b04183afe43.

JiggaScout is a separately modified application, created December 24, 2026, from JiggaGrid v1.1.0. Retained native Android Java shell, secure paired RFCOMM transport, scheduler ; reused the original team-supplied logo and launcher artwork; changed package, Bluetooth service UUID, approved scout limit, UI and messages. All scouting-specific model, offline form editor, observation entry, reports, CSV and backup are new. No upstream browser dependencies, audio recordings, samples, CAD, network services or other inherited frontend assets are bundled. Team artwork identifies the team and is not a grant of trademark rights.

The matching corresponding source consists of this repository, including Java and unminified HTML/CSS/JavaScript, bundled team-supplied logo, manifest, tests and build script. See README.md for reproducible build prerequisites. Android SDK and JDK/ECJ are external build tools. No private signing key is needed to build your own modified version. To install your own build over an existing signed APK you need the same key or must back up and uninstall first.


## Additional modifications (2026-12-27)
Beta 3 adapts the JiggaGrid 2.0.0 persistent Bluetooth transport and app-clock mechanism independently for one Junction plus five Scout Tablets. Distinct Lab and future production package/service IDs, compact toolbar, touch profiles, modular editable historical practice templates, portable game form/schema and offline ordered schedule import, compact form dictionary for local/peer snapshots and automated tests were added by Team 6344. No code coupling or data exchange with JiggaGrid. Game names are descriptive references to FIRST games; practice measurements are independently authored, not official scoring.

Beta 8 adds compact answered-field indices, validated content-digest snapshot deltas, bounded full-snapshot chunk transfer, actual application byte counters and capped reconnect delays. The original GPL-3.0-only attribution and source availability remain unchanged.

Beta 9 adapts the JiggaGrid 2.1 Lab idle dimming policy and native activity controls, preserving the original GPL-3.0-only attribution.

Beta 10 adds bounded Junction listening-socket recovery and diagnostics, with isolated incoming peer failure handling. GPL-3.0-only attribution retained.

1.0 student-training candidate adds independently authored REBUILT observation fields, counter batch steps, historical lineup reference and original training instructions. It does not reproduce the game manual or official score records and does not imply FIRST endorsement.

Private 1.0 candidate revision 10001 restores separate AUTO, transition, Shift 1–4 and endgame estimated fuel observations with batch controls. The existing combined and legacy templates remain selectable and historically saved schemas are unchanged.

2026-12-29, Lab 1.1.0 Beta 1: integrates the local branding, clock and Bluetooth controls into one compact responsive header; adds JiggaPlan-style LAB launcher overlays adapted from Team 6344 artwork, preserves package/service isolation and extends header verification. Corrects a host-test counter sampling race without changing the underlying transport. GPL-3.0-only attribution retained.

Rubik variable font (Latin subset): copyright its authors, licensed under the SIL Open Font License 1.1. See www/RUBIK-LICENSE.txt. Used locally in the suite header and Settings panel; no network font loading.
