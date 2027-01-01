# Physical-device verification procedure (required before any device claim)

CI cannot run these checks (no device, no emulator image, no screen reader). Until every row below has a recorded result, each is **NOT RUN - RUNNER CAPABILITY** and remains a release blocker (revised brief sections 12, 15, 18). Desktop results are not a substitute.

Record for every session: device model, Android version and build number, WebView/Chrome version, build type (debug or release), APK SHA-256, date, tester, duration.

| # | Check | Procedure | Pass condition | Result |
|---|---|---|---|---|
| 1 | Install | `adb install -r right-of-way-debug.apk` (or the signed release) | installs, launcher icon and name correct | NOT RUN |
| 2 | Cold launch | force-stop, then `adb shell am start -W -n app.rightofway.game/.MainActivity`; repeat 10 times; the studio screen counts as the first screen accepting input | median and worst `TotalTime` at most 3.0 s; the splash holds 2.6 s by design, so also record time to first input acceptance (Skip visible) | NOT RUN |
| 3 | Input feedback | screen-record at 60 fps or use Perfetto; tap a tool and measure input event to visible change | at most 100 ms | NOT RUN |
| 4 | Frame rate | `adb shell dumpsys gfxinfo app.rightofway.game framestats` during a full L016 simulation at 1x, three runs | at least 50 FPS average, janky-frame share recorded | NOT RUN |
| 5 | Memory over 50 retries | `adb shell dumpsys meminfo app.rightofway.game` (Java heap, native heap, total PSS) after each of 50 retries, three runs, thresholds from `docs/PERFORMANCE.md` (growth at most 1.5 MB Java heap, no sustained trend); add native/PSS thresholds before measuring | no sustained upward trend after GC | NOT RUN |
| 6 | Back button | press Back on Home, Campaign, Briefing, Planning, with the configuration sheet open, during targeting, during simulation, on Result, Help, About, Settings, Splash | each goes to the documented place (`__rowBack` order); on Home the app exits | NOT RUN |
| 7 | Lifecycle | background during planning with a partial plan, return; background during simulation, return; `adb shell am kill app.rightofway.game` then reopen | plan and level kept or recovered with no crash; no corrupt save | NOT RUN |
| 8 | Rotation and system bars | rotate during planning and with the sheet open; gesture navigation and 3-button navigation; display cutout | level and applied plan preserved; no control under a bar or cutout | NOT RUN |
| 9 | Offline | airplane mode, cold launch, play one level | fully playable, no error | NOT RUN |
| 10 | TalkBack | enable TalkBack (record version); complete L001 using only TalkBack: Home, Campaign, Briefing, Planning, apply, run, result | every control reachable with a meaningful name; result announced | NOT RUN |
| 11 | Font scale | set system font size to the largest, and Display size largest | no clipped critical control; Apply and Run reachable | NOT RUN |
| 12 | Console errors | `adb logcat -s chromium:E` during the journey | none attributable to the app | NOT RUN |
