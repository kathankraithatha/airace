<div align="center">

# AIRace

### Two AI models. One photo. One phone. No cloud.

Snap a photo of your travel gear, and two small vision models race on your phone's CPU to turn it into a packing checklist.

![Expo SDK 54](https://img.shields.io/badge/Expo-SDK%2054-000020?logo=expo&logoColor=white)
![React Native 0.81](https://img.shields.io/badge/React%20Native-0.81-61DAFB?logo=react&logoColor=black)
![TypeScript](https://img.shields.io/badge/TypeScript-5.9-3178C6?logo=typescript&logoColor=white)
![llama.rn](https://img.shields.io/badge/inference-llama.rn-FFB347)
![On-device](https://img.shields.io/badge/AI-100%25%20on--device-5CE1FF)
![Tests](https://img.shields.io/badge/tests-36%20passing-2EA44F)

</div>

<p align="center">
  <img src="docs/images/measure/g1-race.gif" alt="Two models racing on a phone" width="760" />
</p>

---

## Contents

- [How a race works](#how-a-race-works)
- [See it in action](#see-it-in-action)
- [The models](#the-models)
- [Results on a real phone](#results-on-a-real-phone)
- [Privacy: what leaves the phone](#privacy-what-leaves-the-phone)
- [Getting started](#getting-started)
- [Project structure](#project-structure)
- [Status and limits](#status-and-limits)
- [License](#license)

---

## How a race works

```
   Your photo
        │
        ▼
   Resized once to 512 px  ──────────────┐
        │                                │
        ▼                                ▼
   Racer A                         Racer B
   (4 CPU threads)                 (4 CPU threads)
        │                                │
        └──────────►  FINISH  ◄──────────┘
          First to list 5 different items wins
```

1. **Pick a photo** with the camera or from your library.
2. **Both models start at the same moment**, with the same photo and the same prompt.
3. **Each model lists what it sees**, one item at a time. Repeated items are dropped and don't count.
4. **First to 5 different items wins.** If neither gets there, the one with more items wins, then the faster one.

The model's memory is cleared before every race, so racing the same photo twice isn't artificially faster. You can tap either racer to swap in another model from the catalog.

## See it in action

<table>
  <tr>
    <td width="50%" align="center">
      <img src="docs/images/measure/g2-finish.gif" alt="The finish line" /><br />
      <b>The finish.</b> Items appear as each model writes them.
    </td>
    <td width="50%" align="center">
      <img src="docs/images/measure/g3-results.gif" alt="The results" /><br />
      <b>The results.</b> The pit wall shows what each model listed.
    </td>
  </tr>
</table>

---

## The models

AIRace runs **vision language models (VLMs)**: models that can look at an image and describe it in words. All of them run fully on the phone through [llama.rn](https://github.com/mybigday/llama.rn), the React Native binding for llama.cpp. No internet is needed once they're downloaded.

### The lineup

| Model | Made by | Size (parameters) | Download | Weight precision |
|---|---|:-:|:-:|:-:|
| **LFM2-VL 450M** *(default racer A)* | Liquid AI | 450 million | **483 MB** | 8-bit |
| **SmolVLM 500M** *(default racer B)* | Hugging Face | 500 million | **546 MB** | 8-bit |
| LFM2-VL 1.6B | Liquid AI | 1.6 billion | **1.26 GB** | 4-bit |
| SmolVLM 256M | Hugging Face | 256 million | **279 MB** | 8-bit |

The default matchup puts two models of nearly the same size, from two different makers, against each other.

### What the numbers mean

- **Parameters** are the numbers a model learned during training. More parameters usually means a smarter model, but also a slower one: on a phone CPU, every word costs work in proportion to the parameter count. That's why the 450M model finished in about half the time of the 1.6B model in testing.
- **Weight precision** is how much space each parameter takes. *8-bit* (`Q8_0`) keeps the model close to its original quality. *4-bit* (`Q4_0`) halves the size again, which is how the 1.6B model fits in 1.26 GB instead of about 3 GB.
- **Download size** is everything the app fetches for that model, once. You only download the two models you race.

### What's inside each download

Each model is two files in the [GGUF](https://huggingface.co/docs/hub/gguf) format, both fetched from Hugging Face without an account:

| Model | Language model ("the brain") | Vision projector ("the eyes") | Total |
|---|---|---|---|
| LFM2-VL 450M | 379 MB · `Q8_0` | 104 MB · `Q8_0` | 483 MB |
| SmolVLM 500M | 437 MB · `Q8_0` | 109 MB · `Q8_0` | 546 MB |
| LFM2-VL 1.6B | 696 MB · `Q4_0` | 564 MB · `Q8_0` | 1.26 GB |
| SmolVLM 256M | 175 MB · `Q8_0` | 104 MB · `Q8_0` | 279 MB |

The **vision projector** turns the photo into something the language model can read. The **language model** then writes the checklist.

### Run settings (same for both racers)

| Setting | Value | In plain words |
|---|---|---|
| Image size | 512 px, long edge | The photo is shrunk once and both models read the same file |
| CPU threads | 4 per model | Each racer gets half of an 8-core phone |
| Context window | 4,096 tokens | How much the model can hold in mind at once |
| Output cap | 384 tokens | A hard stop; a racer normally stops earlier, at its 5th item |
| Prompt | One shared prompt | Both models get exactly the same instruction |

The model catalog, with exact URLs and byte sizes, is in [`src/ai/ondevice/models.ts`](src/ai/ondevice/models.ts). The default matchup is in [`src/race/config.ts`](src/race/config.ts).

---

## Results on a real phone

Four races on a realme RMX5033 (MediaTek Dimensity 7300, Android 16), CPU only. Times come from [Measure.sh](https://measure.sh) traces.

<p align="center">
  <img src="docs/images/measure/2-all-races.png" alt="Four races, three models" width="820" />
</p>

| Race | Racer A | Racer B | Winner |
|:-:|---|---|---|
| 1 | LFM2-VL 450M: 11.2 s, 5 items | SmolVLM 500M: 50.8 s, 1 item | LFM2-VL 450M |
| 2 | LFM2-VL 450M: 16.6 s, 5 items | LFM2-VL 1.6B: 32.4 s, 5 items | LFM2-VL 450M |
| 3 | LFM2-VL 450M: 27.6 s, 5 items | LFM2-VL 1.6B: 57.2 s, 5 items | LFM2-VL 450M |
| 4 | SmolVLM 500M: 104.0 s, 1 item | LFM2-VL 1.6B: 72.0 s, 5 items | LFM2-VL 1.6B |

<details>
<summary><b>Small vs big: LFM2-VL 450M against LFM2-VL 1.6B</b></summary>
<br />
<p align="center">
  <img src="docs/images/measure/1-head-to-head.png" alt="LFM2-VL 450M vs LFM2-VL 1.6B" width="820" />
</p>

Same maker, 3.6× the parameters. The smaller model won both races and loaded in 1.0 s, against 4.0 to 9.4 s for the larger one.
</details>

<details>
<summary><b>The phone heats up: why later races are slower</b></summary>
<br />
<p align="center">
  <img src="docs/images/measure/3-phone-heat.png" alt="The phone slowed down as it worked" width="820" />
</p>

Thermal throttling was flagged on all 8 model runs, and app memory rose from 0.25 GB to 2.47 GB with no crash. For a fair comparison, let the phone cool between races.
</details>

---

## Privacy: what leaves the phone

The photo, the prompt and the checklist **never leave the device**. The app sends only timing and counts to [Measure.sh](https://measure.sh), for performance monitoring.

<p align="center">
  <img src="docs/images/measure/4-what-leaves.png" alt="What leaves the phone" width="820" />
</p>

<details>
<summary><b>How it's enforced</b></summary>
<br />

- **An allowlist guards every attribute.** Unknown keys are dropped, and values must look like IDs, so free text is dropped even under an allowed key. This is covered by [`__tests__/privacy.test.ts`](__tests__/privacy.test.ts).

  <p align="center">
    <img src="docs/images/measure/6-allowlist.png" alt="The allowlist in one call" width="760" />
  </p>

- **Error messages become categories**, such as `[model_load_failed]`. The stack trace is kept.
- **Crash screenshots are masked on the phone** before upload: all text, images and video are covered.

  <p align="center">
    <img src="docs/images/measure/5-masked-screenshot.png" alt="A crash screenshot, masked on the phone" width="760" />
  </p>

</details>

---

## Getting started

### You'll need

- Node.js 20 or newer
- An arm64 Android phone with USB debugging on, or the Android SDK set up locally
- About 1.1 GB of free space on the phone for the two default models

> **Note:** Expo Go is not supported. AIRace uses native modules (llama.rn), so it needs a development build.

### Install and run

```bash
git clone https://github.com/kathankraithatha/airace.git
cd airace
npm install

# Optional: telemetry. The app runs fine without it.
cp .env.example .env          # then add your Measure keys

npm run prebuild              # generates the native project
npm run android               # builds and installs the dev build
npm start                     # starts Metro
```

Then in the app:

1. Tap **Download models**. Both racers download once, with progress.
2. Pick a photo with **Camera** or **Library**.
3. Tap **Start race**.

Setting up the Measure key is covered in [docs/KEYS.md](docs/KEYS.md).

### Checks

```bash
npm test             # 36 Jest tests, no device needed
npm run typecheck    # TypeScript
npm run lint         # ESLint
```

The full device test procedure is in [docs/TESTING.md](docs/TESTING.md).

---

## Project structure

```
src/
├── app/              Expo Router: the race screen and root layout
├── ai/
│   ├── ondevice/     model catalog, downloads, llama.rn engine
│   ├── race.ts       runs both lanes and picks the winner
│   ├── checklist.ts  turns the token stream into clean, unique items
│   └── prompt.ts     the one prompt both models get
├── race/             race controller, model list, default matchup
├── image/            photo → 512 px JPEG shared by both lanes
├── connectivity/     online/offline status
├── instrumentation/  Measure spans, events, errors and the allowlist
└── ui/               theme, track, cards and panels
__tests__/            Jest tests
docs/                 architecture, keys, testing
```

More detail is in [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md).

### Built with

| | |
|---|---|
| **App** | Expo SDK 54, React Native 0.81, Expo Router, Reanimated |
| **On-device AI** | llama.rn (llama.cpp) with GGUF models from Hugging Face |
| **Monitoring** | Measure.sh React Native SDK |
| **Testing** | Jest with jest-expo |

---

## Status and limits

- Tested on one device: a realme RMX5033 (MediaTek Dimensity 7300, Android 16).
- Model files are checked by size, not by hash.
- If the app is closed mid-download, that download starts again from zero. Partial files are never marked ready.
- Speed depends on the phone's temperature: a hot phone runs slower.

## License

Demo code for illustration. The models carry their own licences: **LFM2-VL** is under Liquid AI's LFM Open License v1.0, and **SmolVLM** is under Apache 2.0.

<div align="center">
<br />
<sub>Two models, one finish line.</sub>
</div>
