# Giving the app its key

AirRace AI needs one key, for Measure. The app runs without it, with telemetry off. The models download from Hugging Face without an account.

| Key | Needed for | Where it goes | Rebuild needed? |
|---|---|---|---|
| Measure Android API key | Telemetry (spans, events, errors) | `.env`, then `npm run prebuild` and reinstall | Yes (native) |

Never paste a key into a chat, a commit, or a file that is tracked by git.

## Set the Measure key

1. In the Measure dashboard, create an Android app with the package name `dev.airrace.ai`.
2. Copy its API key and API URL.
3. Open `.env` in the project root and set:

   ```
   MEASURE_ANDROID_API_KEY=<your key>
   MEASURE_ANDROID_API_URL=<the URL Measure gave you>
   ```

4. Regenerate the native project and rebuild. The key is written into the Android manifest at prebuild time:

   ```bash
   npm run prebuild
   npm run android
   ```

## Check the key is in use

After a race, sessions and spans appear in the AirRace AI app in Measure. If the key is missing, nothing appears and the app still runs.

## Rotate the key

If the key is pasted anywhere it shouldn't be, rotate it in the Measure dashboard, update `.env`, and rebuild.
