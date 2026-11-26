#!/bin/sh
# Run by the device check when scripts/android-check.mjs fails (.github/workflows/android-check.yml).
# Saves what is needed to tell a problem in the app from an emulator that died: the device log, if the emulator
# still answers, and the state of the test machine. Always ends as a failure.
OUT="${OUT:-emu-out}"
mkdir -p "$OUT"
timeout 60 adb logcat -d -v threadtime > "$OUT/logcat-after-failure.txt" 2>&1
timeout 30 adb logcat -d -b crash > "$OUT/crash-buffer.txt" 2>&1
{
  date -u
  echo '--- memory'
  free -m
  echo '--- emulator process'
  pgrep -fa qemu || echo 'no emulator process left'
  echo '--- disk'
  df -h / /tmp
  echo '--- emulator crash folder'
  ls -laR /tmp/android-runner 2>&1 | head -120
  echo '--- last kernel messages'
  sudo dmesg -T 2>&1 | tail -80
} > "$OUT/runner-state.txt" 2>&1
# The emulator writes a crash report here when it stops itself. Keep the small files only.
mkdir -p "$OUT/emulator-crash"
find /tmp/android-runner -type f -size -20M 2>/dev/null | head -40 | while read -r f; do
  cp --parents "$f" "$OUT/emulator-crash/" 2>/dev/null
done
exit 1
