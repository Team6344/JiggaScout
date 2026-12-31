#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."
work="$(mktemp -d)"
trap 'rm -rf "$work"' EXIT
src=(android/src/org/team6344/jiggascout/PublicDataPolicy.java android/tests/PublicDataPolicyTest.java)
if command -v javac >/dev/null; then
 javac -source 8 -target 8 -d "$work" "${src[@]}"
else
 : "${ECJ_JAR:?Set ECJ_JAR or install a JDK}"
 java -jar "$ECJ_JAR" -source 8 -target 8 -d "$work" "${src[@]}"
fi
java -cp "$work" org.team6344.jiggascout.PublicDataPolicyTest
