import { manipulateAsync, SaveFormat } from 'expo-image-manipulator'
import * as FileSystem from 'expo-file-system/legacy'

import { bytesBucket, reportHandledError, startTrace } from '../instrumentation'

/**
 * Long edge in px. Both racers get this same file, so the comparison stays fair.
 * 512 px is the tile size of both LFM2-VL and SmolVLM, so the photo is encoded as
 * a single tile. At 768 px it was split into many tiles and the vision step alone
 * took over 100 s on a phone CPU.
 */
export const RACE_IMAGE_EDGE_PX = 512

export type PreparedImage = {
  /** file:// URI of the resized JPEG that both racers read. */
  uri: string
  width: number
  height: number
  bytes: number
}

/**
 * Resizes (long edge to RACE_IMAGE_EDGE_PX) and JPEG-encodes the picked photo once.
 * The result feeds both lanes so neither gets a different input. Telemetry gets
 * only a size bucket.
 */
export const prepareImage = async (sourceUri: string, sourceWidth: number, sourceHeight: number): Promise<PreparedImage> => {
  const trace = startTrace('image_prepare')
  try {
    const portrait = sourceHeight > sourceWidth
    const resize = portrait ? { height: RACE_IMAGE_EDGE_PX } : { width: RACE_IMAGE_EDGE_PX }
    const result = await manipulateAsync(sourceUri, [{ resize }], { compress: 0.8, format: SaveFormat.JPEG })
    const info = await FileSystem.getInfoAsync(result.uri)
    const bytes = info.exists ? info.size : 0
    trace.end({ image_bytes_bucket: bytesBucket(bytes) })
    return { uri: result.uri, width: result.width, height: result.height, bytes }
  } catch (error) {
    trace.end({}, 'error')
    reportHandledError(error, 'image_prepare_failed')
    throw error
  }
}
