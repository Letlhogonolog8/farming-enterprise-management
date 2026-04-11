$adb = Join-Path $env:LOCALAPPDATA "Android\Sdk\platform-tools\adb.exe"

if (-not (Test-Path $adb)) {
  Write-Error "adb.exe not found at $adb. Install Android SDK Platform-Tools from Android Studio."
  exit 1
}

& $adb devices
& $adb reverse tcp:8081 tcp:8081

$env:EXPO_NO_DEPENDENCY_VALIDATION = "1"
npx expo start --clear --localhost
