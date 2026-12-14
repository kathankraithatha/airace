# Architecture

AirRace AI is a single-screen Expo app. Two vision models run on the phone's CPU through llama.rn, get the same photo and prompt at the same moment, and race to list 5 different items. Measure records the app around them.

## Files

| File | What it does |
|---|---|
| `src/app/_layout.tsx` | Starts Measure's JS layer and wraps the app in `SafeAreaProvider`. |
| `src/app/index.tsx` | The race screen: track, matchup card, download card, photo, buttons, pit wall and scoreboard. |
| `src/race/useRaceController.ts` | Joins connectivity, the matchup, model downloads, the prepared photo and the race. The one place where UI state changes. |
| `src/race/config.ts` | The model list, the default matchup and the token cap. |
| `src/ai/race.ts` | Runs both lanes at once and decides the winner. Pure apart from telemetry. |
| `src/ai/ondevice/engine.ts` | Loads each model once (GGUF + vision projector), clears its cache before every race, and streams items. |
| `src/ai/ondevice/models.ts` | The catalog with fixed download URLs and sizes, download with progress, and readiness checks. |
| `src/ai/checklist.ts` | Turns the token stream into clean, unique items. |
| `src/ai/prompt.ts` | The one prompt both models get. |
| `src/image/prepare.ts` | Resizes the photo once, to 512 px on its long edge, and both lanes read the same file. |
| `src/connectivity/useConnectivity.ts` | Online or offline, from expo-network. |
| `src/instrumentation/` | Measure spans, checkpoints, events, sanitized errors and the attribute allowlist. |

## A race

```
Start race ──► prepareImage (512 px) ──► runRound
                                           │  race_round span (parent)
                                           ├─ lane A: inference_ondevice span ── model_ready, item_1 … item_5
                                           └─ lane B: inference_ondevice span ── model_ready, item_1 … item_5
                                           ▼
                                       decideWinner ──► scoreboard + race_completed event
```

- Each model gets 4 CPU threads. The phone in testing has 8 cores.
- A lane stops at its 5th unique item, or after 3 repeated lines in a row.
- The winner rule: first to 5 items wins. If neither gets there, more items wins, then the faster one.

## Telemetry

- Every attribute passes through an allowlist (`src/instrumentation/attributes.ts`). String values must look like identifiers, so free text is dropped even under an allowed key.
- Error messages are replaced with a category such as `[model_load_failed]`. The stack trace is kept.
- The photo, the prompt and the items never leave the phone.
- Measure's own defaults cover the rest: session replay is an event timeline, crash screenshots are masked on the device, and HTTP bodies and headers are off unless enabled per URL.
