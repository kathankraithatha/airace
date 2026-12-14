import * as ImagePicker from 'expo-image-picker'
import { useCallback, useEffect, useRef, useState } from 'react'

import { TARGET_ITEMS } from '../ai/checklist'
import { createOnDeviceEngine, ensureModelLoaded, releaseModelsExcept } from '../ai/ondevice/engine'
import { CATALOG, downloadModel, isModelReady, totalDownloadBytes, type DownloadProgress } from '../ai/ondevice/models'
import { promptFor, DEFAULT_PROMPT_VERSION } from '../ai/prompt'
import { idleLanes, runRound, type Lanes, type RaceReport } from '../ai/race'
import type { EngineId, EngineInput } from '../ai/types'
import { useConnectivity, type ConnectivityState } from '../connectivity/useConnectivity'
import { DEFAULT_MATCHUP, MAX_TOKENS, ONDEVICE_VARIANTS, type OnDeviceVariant } from './config'
import { reportHandledError } from '../instrumentation'
import { prepareImage, type PreparedImage } from '../image/prepare'

export type DownloadState =
  | { status: 'checking' }
  | { status: 'missing'; missing: OnDeviceVariant[]; bytes: number }
  | { status: 'downloading'; current: OnDeviceVariant; progress: DownloadProgress }
  | { status: 'ready' }
  | { status: 'error'; missing: OnDeviceVariant[]; bytes: number }

export type Matchup = Record<EngineId, OnDeviceVariant>

export type RaceState = {
  connectivity: ConnectivityState
  matchup: Matchup
  image: PreparedImage | null
  imagePreparing: boolean
  download: DownloadState
  running: boolean
  lanes: Lanes
  /** Finished races, newest first. */
  history: RaceReport[]
  notice: string | null
}

const HISTORY_LIMIT = 10

const missingOf = async (matchup: Matchup): Promise<OnDeviceVariant[]> => {
  const unique = [...new Set([matchup.a, matchup.b])]
  const ready = await Promise.all(unique.map((v) => isModelReady(v)))
  return unique.filter((_, i) => !ready[i])
}

const missingState = (missing: OnDeviceVariant[], status: 'missing' | 'error' = 'missing'): DownloadState =>
  missing.length === 0
    ? { status: 'ready' }
    : { status, missing, bytes: missing.reduce((sum, v) => sum + totalDownloadBytes(CATALOG[v]), 0) }

export const useRaceController = () => {
  const connectivity = useConnectivity()

  // The matchup starts from the default and the user can swap either racer in the app.
  const [matchup, setMatchup] = useState<Matchup>({ ...DEFAULT_MATCHUP })

  const [image, setImage] = useState<PreparedImage | null>(null)
  const [imagePreparing, setImagePreparing] = useState(false)
  const [download, setDownload] = useState<DownloadState>({ status: 'checking' })
  const [running, setRunning] = useState(false)
  const [lanes, setLanes] = useState<Lanes>(idleLanes)
  const [history, setHistory] = useState<RaceReport[]>([])
  const [notice, setNotice] = useState<string | null>(null)
  const downloadAbort = useRef<AbortController | null>(null)
  const raceAbort = useRef<AbortController | null>(null)

  // Check whether both racers are already on disk (works fully offline).
  useEffect(() => {
    let alive = true
    setDownload({ status: 'checking' })
    void missingOf(matchup).then((missing) => {
      if (alive) setDownload(missingState(missing))
    })
    return () => {
      alive = false
    }
  }, [matchup])

  // Load both racers into memory as soon as they are on disk, so the race measures
  // inference only and not the one-off cost of reading the model files. Models that
  // are no longer in the matchup are released to free memory.
  useEffect(() => {
    if (download.status !== 'ready') return
    void releaseModelsExcept([matchup.a, matchup.b]).then(async () => {
      // Load one after the other to avoid two large reads competing for memory at once.
      // This effect can run with the previous matchup's 'ready' status for one render after a swap,
      // so check the files first instead of logging a load error for a model that isn't downloaded.
      for (const variant of [matchup.a, matchup.b]) {
        if (await isModelReady(variant)) await ensureModelLoaded(variant).catch(() => undefined)
      }
    })
  }, [download.status, matchup])

  /** Swaps a lane's model to the next catalog model that is not already in the other lane. */
  const cycleRacer = useCallback(
    (lane: EngineId) => {
      if (running) return
      setLanes(idleLanes)
      setMatchup((current) => {
        const other = lane === 'a' ? current.b : current.a
        const start = ONDEVICE_VARIANTS.indexOf(current[lane])
        for (let step = 1; step <= ONDEVICE_VARIANTS.length; step += 1) {
          const next = ONDEVICE_VARIANTS[(start + step) % ONDEVICE_VARIANTS.length]
          if (next !== other) return { ...current, [lane]: next }
        }
        return current
      })
    },
    [running],
  )

  const pickImage = useCallback(async (source: 'camera' | 'library') => {
    const permission =
      source === 'camera' ? await ImagePicker.requestCameraPermissionsAsync() : await ImagePicker.requestMediaLibraryPermissionsAsync()
    if (!permission.granted) {
      setNotice(source === 'camera' ? 'Camera permission is needed to take a photo.' : 'Photo access is needed to choose a picture.')
      return
    }
    const result =
      source === 'camera'
        ? await ImagePicker.launchCameraAsync({ mediaTypes: ['images'], quality: 1 })
        : await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], quality: 1 })
    const asset = result.canceled ? undefined : result.assets[0]
    if (!asset) return
    setImagePreparing(true)
    setNotice(null)
    try {
      setImage(await prepareImage(asset.uri, asset.width, asset.height))
    } catch {
      setNotice('That photo could not be prepared. Try another one.')
    } finally {
      setImagePreparing(false)
    }
  }, [])

  /** Downloads every racer of the current matchup that is not on disk yet, one after the other. */
  const startDownload = useCallback(() => {
    if (downloadAbort.current) return
    const controller = new AbortController()
    downloadAbort.current = controller
    void (async () => {
      const missing = await missingOf(matchup)
      try {
        for (const variant of missing) {
          setDownload({ status: 'downloading', current: variant, progress: { receivedBytes: 0, totalBytes: totalDownloadBytes(CATALOG[variant]), fraction: 0 } })
          await downloadModel(variant, (progress) => setDownload({ status: 'downloading', current: variant, progress }), controller.signal)
        }
        setDownload({ status: 'ready' })
      } catch (error) {
        const left = await missingOf(matchup)
        if (controller.signal.aborted) setDownload(missingState(left))
        else {
          setDownload(missingState(left, 'error'))
          setNotice('Model download failed. Check your connection and try again.')
          reportHandledError(error, 'model_download_failed')
        }
      } finally {
        downloadAbort.current = null
      }
    })()
  }, [matchup])

  const cancelDownload = useCallback(() => {
    downloadAbort.current?.abort()
  }, [])

  const startRace = useCallback(async () => {
    if (running || !image) return
    if (download.status !== 'ready') {
      setNotice('Download both models before racing.')
      return
    }
    const controller = new AbortController()
    raceAbort.current = controller
    setRunning(true)
    setNotice(null)
    setLanes(idleLanes)

    const input: EngineInput = {
      imageUri: image.uri,
      prompt: promptFor(DEFAULT_PROMPT_VERSION),
      maxTokens: MAX_TOKENS,
      targetItems: TARGET_ITEMS,
    }

    try {
      const report = await runRound({
        models: matchup,
        input,
        engines: { a: createOnDeviceEngine('a', matchup.a), b: createOnDeviceEngine('b', matchup.b) },
        signal: controller.signal,
        onUpdate: setLanes,
        settings: { prompt_version: DEFAULT_PROMPT_VERSION, max_tokens: MAX_TOKENS },
      })
      // A race the user stopped is not a result.
      if (!controller.signal.aborted) setHistory((prev) => [report, ...prev].slice(0, HISTORY_LIMIT))
    } catch (error) {
      reportHandledError(error, 'unknown')
      setNotice('The race stopped unexpectedly. The app is still usable.')
    } finally {
      raceAbort.current = null
      setRunning(false)
    }
  }, [running, image, download.status, matchup])

  const stopRace = useCallback(() => {
    raceAbort.current?.abort()
  }, [])

  // Restart = run the same photo again from a clean slate. If a race is still
  // running, it is cancelled first and the new one starts once it has wound down.
  const pendingRestart = useRef(false)
  const restartRace = useCallback(() => {
    if (!image) return
    if (running) {
      pendingRestart.current = true
      raceAbort.current?.abort()
      return
    }
    void startRace()
  }, [image, running, startRace])

  useEffect(() => {
    if (running || !pendingRestart.current) return
    pendingRestart.current = false
    void startRace()
  }, [running, startRace])

  const state: RaceState = {
    connectivity,
    matchup,
    image,
    imagePreparing,
    download,
    running,
    lanes,
    history,
    notice,
  }

  return { state, pickImage, startDownload, cancelDownload, startRace, stopRace, restartRace, cycleRacer }
}
