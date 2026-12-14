import * as FileSystem from 'expo-file-system/legacy'

import { reportHandledError, startTrace, trackEvent } from '../../instrumentation'
import type { OnDeviceVariant } from '../../race/config'

/**
 * On-device model catalog. URLs and exact byte sizes are fixed in code. Sizes were read from Hugging Face Content-Length headers and are used
 * to verify each download.
 */
type CatalogFile = { url: string; fileName: string; bytes: number }
export type CatalogEntry = {
  variant: OnDeviceVariant
  /** Model name as its maker publishes it. */
  label: string
  maker: string
  /** Parameter count as the maker states it (shown in the UI), and as a number for comparisons. */
  params: string
  paramCount: number
  /** Weight quantisation of the language-model file. */
  quant: string
  model: CatalogFile
  projector: CatalogFile
}

export const CATALOG: Record<OnDeviceVariant, CatalogEntry> = {
  lfm2_vl_1_6b: {
    variant: 'lfm2_vl_1_6b',
    label: 'LFM2-VL 1.6B',
    maker: 'Liquid AI',
    params: '1.6B',
    paramCount: 1_600_000_000,
    quant: 'Q4_0',
    model: {
      url: 'https://huggingface.co/LiquidAI/LFM2-VL-1.6B-GGUF/resolve/main/LFM2-VL-1.6B-Q4_0.gguf',
      fileName: 'LFM2-VL-1.6B-Q4_0.gguf',
      bytes: 695_750_048,
    },
    projector: {
      url: 'https://huggingface.co/LiquidAI/LFM2-VL-1.6B-GGUF/resolve/main/mmproj-LFM2-VL-1.6B-Q8_0.gguf',
      fileName: 'mmproj-LFM2-VL-1.6B-Q8_0.gguf',
      bytes: 564_115_648,
    },
  },
  lfm2_vl_450m: {
    variant: 'lfm2_vl_450m',
    label: 'LFM2-VL 450M',
    maker: 'Liquid AI',
    params: '450M',
    paramCount: 450_000_000,
    quant: 'Q8_0',
    model: {
      url: 'https://huggingface.co/LiquidAI/LFM2-VL-450M-GGUF/resolve/main/LFM2-VL-450M-Q8_0.gguf',
      fileName: 'LFM2-VL-450M-Q8_0.gguf',
      bytes: 379_215_264,
    },
    projector: {
      url: 'https://huggingface.co/LiquidAI/LFM2-VL-450M-GGUF/resolve/main/mmproj-LFM2-VL-450M-Q8_0.gguf',
      fileName: 'mmproj-LFM2-VL-450M-Q8_0.gguf',
      bytes: 103_890_016,
    },
  },
  smolvlm_500m: {
    variant: 'smolvlm_500m',
    label: 'SmolVLM 500M',
    maker: 'Hugging Face',
    params: '500M',
    paramCount: 500_000_000,
    quant: 'Q8_0',
    model: {
      url: 'https://huggingface.co/ggml-org/SmolVLM-500M-Instruct-GGUF/resolve/main/SmolVLM-500M-Instruct-Q8_0.gguf',
      fileName: 'SmolVLM-500M-Instruct-Q8_0.gguf',
      bytes: 436_806_912,
    },
    projector: {
      url: 'https://huggingface.co/ggml-org/SmolVLM-500M-Instruct-GGUF/resolve/main/mmproj-SmolVLM-500M-Instruct-Q8_0.gguf',
      fileName: 'mmproj-SmolVLM-500M-Instruct-Q8_0.gguf',
      bytes: 108_783_360,
    },
  },
  smolvlm_256m: {
    variant: 'smolvlm_256m',
    label: 'SmolVLM 256M',
    maker: 'Hugging Face',
    params: '256M',
    paramCount: 256_000_000,
    quant: 'Q8_0',
    model: {
      url: 'https://huggingface.co/ggml-org/SmolVLM-256M-Instruct-GGUF/resolve/main/SmolVLM-256M-Instruct-Q8_0.gguf',
      fileName: 'SmolVLM-256M-Instruct-Q8_0.gguf',
      bytes: 175_054_528,
    },
    projector: {
      url: 'https://huggingface.co/ggml-org/SmolVLM-256M-Instruct-GGUF/resolve/main/mmproj-SmolVLM-256M-Instruct-Q8_0.gguf',
      fileName: 'mmproj-SmolVLM-256M-Instruct-Q8_0.gguf',
      bytes: 103_769_856,
    },
  },
}

export const totalDownloadBytes = (entry: CatalogEntry) => entry.model.bytes + entry.projector.bytes

const modelDir = (variant: OnDeviceVariant) => `${FileSystem.documentDirectory}models/${variant}/`

export type LocalPaths = { model: string; projector: string }

export const localPaths = (variant: OnDeviceVariant): LocalPaths => ({
  model: `${modelDir(variant)}${CATALOG[variant].model.fileName}`,
  projector: `${modelDir(variant)}${CATALOG[variant].projector.fileName}`,
})

const fileReady = async (uri: string, expectedBytes: number): Promise<boolean> => {
  const info = await FileSystem.getInfoAsync(uri)
  return info.exists && info.size === expectedBytes
}

/** True only when both files exist and match their expected byte size. */
export const isModelReady = async (variant: OnDeviceVariant): Promise<boolean> => {
  const entry = CATALOG[variant]
  const paths = localPaths(variant)
  const [a, b] = await Promise.all([fileReady(paths.model, entry.model.bytes), fileReady(paths.projector, entry.projector.bytes)])
  return a && b
}

export type DownloadProgress = { receivedBytes: number; totalBytes: number; fraction: number }

/**
 * Downloads both files for a variant, reporting combined progress. Each file is
 * written to a .part name and moved into place only after its size checks out,
 * so an interrupted download never looks ready.
 */
export const downloadModel = async (variant: OnDeviceVariant, onProgress: (p: DownloadProgress) => void, signal?: AbortSignal): Promise<void> => {
  const entry = CATALOG[variant]
  const total = totalDownloadBytes(entry)
  const trace = startTrace('model_download', { model_variant: variant })
  await FileSystem.makeDirectoryAsync(modelDir(variant), { intermediates: true })
  const paths = localPaths(variant)
  let doneBytes = 0
  const files: { file: CatalogFile; dest: string }[] = [
    { file: entry.model, dest: paths.model },
    { file: entry.projector, dest: paths.projector },
  ]
  try {
    for (const { file, dest } of files) {
      if (signal?.aborted) throw Object.assign(new Error('download cancelled'), { name: 'AbortError' })
      if (await fileReady(dest, file.bytes)) {
        doneBytes += file.bytes
        onProgress({ receivedBytes: doneBytes, totalBytes: total, fraction: doneBytes / total })
        continue
      }
      const partial = `${dest}.part`
      const task = FileSystem.createDownloadResumable(file.url, partial, {}, (data) => {
        onProgress({
          receivedBytes: doneBytes + data.totalBytesWritten,
          totalBytes: total,
          fraction: (doneBytes + data.totalBytesWritten) / total,
        })
      })
      const onAbort = () => void task.cancelAsync()
      signal?.addEventListener('abort', onAbort)
      try {
        const result = await task.downloadAsync()
        if (!result || result.status !== 200) throw new Error(`download status ${result?.status ?? 'none'}`)
      } finally {
        signal?.removeEventListener('abort', onAbort)
      }
      if (!(await fileReady(partial, file.bytes))) throw new Error('downloaded file size mismatch')
      await FileSystem.moveAsync({ from: partial, to: dest })
      doneBytes += file.bytes
    }
    trace.end({ item_count: files.length })
    trackEvent('model_downloaded', { model_variant: variant, item_count: files.length })
  } catch (error) {
    const aborted = signal?.aborted === true
    const category = aborted ? 'cancelled' : 'model_download_failed'
    trace.end({ error_category: category }, 'error')
    if (!aborted) reportHandledError(error, 'model_download_failed', { model_variant: variant })
    throw error
  }
}
