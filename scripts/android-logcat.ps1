$adb = Join-Path $env:LOCALAPPDATA "Android\Sdk\platform-tools\adb.exe"

if (-not (Test-Path $adb)) {
  Write-Error "adb.exe not found at $adb. Install Android SDK Platform-Tools from Android Studio."
  exit 1
}

& $adb logcat -c
& $adb logcat *:S ReactNativeJS:V ReactNative:V AndroidRuntime:E Expo:V
