#!/usr/bin/env bash
# Starts the built APK on the running emulator and keeps what it shows: screenshots and the log (WebView console
# messages appear there as «chromium»). Fails when the app is not in front or the page did not draw its title.
set -u
mkdir -p smoke
APK=$(find apk -name "*.apk" | head -1)
echo "apk: $APK"
adb install -r "$APK" || exit 1
adb logcat -c
adb shell am start -W -n io.github.asensio94.terraaperta/.MainActivity
sleep 25
adb exec-out screencap -p > smoke/01-start.png
adb shell uiautomator dump /sdcard/ui.xml >/dev/null 2>&1 && adb pull /sdcard/ui.xml smoke/01-start.xml >/dev/null 2>&1
adb shell input swipe 500 1500 500 500 300
sleep 3
adb exec-out screencap -p > smoke/02-scrolled.png
adb logcat -d > smoke/logcat.txt
grep -iE "chromium|AndroidRuntime|terraaperta|WebView" smoke/logcat.txt | tail -150 > smoke/logcat-app.txt
adb shell dumpsys activity activities | grep -E "ResumedActivity|topResumedActivity" | tee smoke/front.txt
echo "--- app log"; tail -60 smoke/logcat-app.txt
grep -q "terraaperta" smoke/front.txt || { echo "the app is not in front"; exit 1; }
grep -q "FATAL EXCEPTION" smoke/logcat.txt && { echo "crash"; exit 1; }
grep -qi "Terra" smoke/01-start.xml || { echo "the first page did not draw"; exit 1; }
echo "smoke ok"
