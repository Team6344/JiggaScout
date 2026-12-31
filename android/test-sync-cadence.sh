#!/usr/bin/env bash
# Test the foreground scheduler independently of Android/Bluetooth hardware.
set -euo pipefail
cd "$(dirname "$0")/.."
work="$(mktemp -d)"
trap 'rm -rf "$work"' EXIT
src=(android/src/org/team6344/jiggascout/SetupReadiness.java android/tests/SetupReadinessTest.java android/src/org/team6344/jiggascout/SyncPresentation.java android/tests/SyncPresentationTest.java android/src/org/team6344/jiggascout/ConnectionDiagnostics.java android/tests/ConnectionDiagnosticsTest.java android/src/org/team6344/jiggascout/ApplicationResetPolicy.java android/tests/ApplicationResetPolicyTest.java android/src/org/team6344/jiggascout/LabTabletResetPolicy.java android/tests/LabTabletResetPolicyTest.java android/src/org/team6344/jiggascout/ScoutApprovalRegistry.java android/tests/ScoutApprovalRegistryTest.java android/src/org/team6344/jiggascout/JunctionListener.java android/tests/JunctionListenerTest.java android/src/org/team6344/jiggascout/IdleDimming.java android/tests/IdleDimmingTest.java android/tests/SnapshotBytesTest.java android/src/org/team6344/jiggascout/WireTraffic.java android/src/org/team6344/jiggascout/SnapshotBytes.java android/src/org/team6344/jiggascout/SyncCadence.java android/tests/SyncCadenceTest.java android/src/org/team6344/jiggascout/JunctionClock.java android/tests/JunctionClockTest.java android/src/org/team6344/jiggascout/PersistentWire.java android/src/org/team6344/jiggascout/PersistentCadence.java android/tests/PersistentCadenceTest.java)
if command -v javac >/dev/null; then
  javac -source 8 -target 8 -d "$work" "${src[@]}"
else
  : "${ECJ_JAR:?Set ECJ_JAR or install a JDK}"
  java -jar "$ECJ_JAR" -source 8 -target 8 -d "$work" "${src[@]}"
fi
java -cp "$work" org.team6344.jiggascout.SyncCadenceTest
java -cp "$work" org.team6344.jiggascout.JunctionClockTest

java -cp "$work" org.team6344.jiggascout.PersistentCadenceTest

java -cp "$work" org.team6344.jiggascout.SnapshotBytesTest

java -cp "$work" org.team6344.jiggascout.IdleDimmingTest

java -cp "$work" org.team6344.jiggascout.JunctionListenerTest

java -cp "$work" org.team6344.jiggascout.ScoutApprovalRegistryTest

java -cp "$work" org.team6344.jiggascout.LabTabletResetPolicyTest

java -cp "$work" org.team6344.jiggascout.ApplicationResetPolicyTest

java -cp "$work" org.team6344.jiggascout.SyncPresentationTest
java -cp "$work" org.team6344.jiggascout.ConnectionDiagnosticsTest

java -cp "$work" org.team6344.jiggascout.SetupReadinessTest
