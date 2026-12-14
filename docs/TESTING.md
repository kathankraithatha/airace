# Testing

Three levels: unit tests (no device), a native build, and races on a physical arm64 phone.

## 1. Unit tests, typecheck and lint

```bash
npm test                 # Jest (jest-expo)
npm run typecheck        # tsc --noEmit
npx expo lint
```

Suites:

- `__tests__/checklist.test.ts`: streaming parser, cleaning, duplicate removal, item cap.
- `__tests__/race.test.ts`: winner rule, both lanes running at once, a model that fails to load, cancellation, error classification. Uses test-only fake engines.
- `__tests__/traces.test.ts`: a lane's span attaches to the race span, and checkpoints are only recorded while a span is open.
- `__tests__/privacy.test.ts`: attribute allowlist, identifier-only string values, image-size buckets, connectivity mapping.

Measure's native module is mocked in `jest.setup.js`, so tests run without a device.

## 2. Native build

Windows: native builds fail on a project path containing spaces or `&`. Keep the project in a short path such as `E:\dev\airrace-app`, or map the folder to a drive letter first:

```powershell
subst X: "<project folder>"
cmd /c "X:\android\gradlew.bat assembleDebug --no-daemon"
subst X: /D            # when finished
```

macOS and Linux don't need this.

## 3. Device test

### Prerequisites

- An arm64 Android phone with USB debugging on. `adb devices` lists it as `device`.
- The dev build installed (`npm run android`), and Metro running (`npm start`).
- The Measure key in `.env` (optional, but needed to inspect telemetry).

### Procedure

1. Open the app and tap **Download models**. Both models of the matchup download once, with progress.
2. Pick a photo with **Camera** or **Library**, then tap **Start race**.
3. Record both lanes: time, items found, and the winner. The pit wall lists each model's items.
4. Tap a model on the "tale of the tape" card to swap it, and race again.
5. Turn on airplane mode and race again. Both lanes should still finish, since nothing needs the network.

   ```bash
   adb shell cmd connectivity airplane-mode enable
   adb shell cmd connectivity airplane-mode disable
   ```

6. Let the phone cool for a few minutes between races that you want to compare. Measure marks thermal throttling on every span, so check it before comparing times.

Take times from the app or from Measure, never from anywhere else.

## 4. Device results

realme RMX5033 (MediaTek Dimensity 7300, Android 16), 12 December 2026, times from Measure `inference_ondevice` spans:

| Race | Racer A | Racer B | Winner |
|---|---|---|---|
| 1 | LFM2-VL 450M: 11.2 s, 5 items | SmolVLM 500M: 50.8 s, 1 item | LFM2-VL 450M |
| 2 | LFM2-VL 450M: 16.6 s, 5 items | LFM2-VL 1.6B: 32.4 s, 5 items | LFM2-VL 450M |
| 3 | LFM2-VL 450M: 27.6 s, 5 items | LFM2-VL 1.6B: 57.2 s, 5 items | LFM2-VL 450M |
| 4 | SmolVLM 500M: 104.0 s, 1 item | LFM2-VL 1.6B: 72.0 s, 5 items | LFM2-VL 1.6B |

Model loads: LFM2-VL 450M 1.0 s, LFM2-VL 1.6B 4.0 s and 9.4 s, SmolVLM 500M 3.0 to 4.1 s. App memory (p50) rose from 0.25 GB to 2.47 GB. Thermal throttling was flagged on all 8 model runs.

## 5. Verification checklist

- [ ] `npm test`, `npm run typecheck` and `npx expo lint` pass.
- [ ] `assembleDebug` succeeds.
- [ ] A race finishes on a physical device, with both lanes listing items.
- [ ] A race finishes in airplane mode.
- [ ] Measure shows one trace per race, with both `inference_ondevice` spans inside `race_round`, and no free text in any attribute.
