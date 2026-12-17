export function base64ToUint8Array(base64: string): Uint8Array {
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

export function uint8ArrayToBase64(bytes: Uint8Array): string {
  const chunkSize = 0x8000;
  const chunks: string[] = [];
  for (let i = 0; i < bytes.length; i += chunkSize) {
    const slice = bytes.subarray(i, i + chunkSize);
    chunks.push(String.fromCharCode.apply(null, Array.from(slice)));
  }
  return btoa(chunks.join(""));
}

export function createWavBlob(base64: string): Blob {
  const bytes = base64ToUint8Array(base64);
  const copy = new Uint8Array(bytes.byteLength);
  copy.set(bytes);
  return new Blob([copy.buffer], { type: "audio/wav" });
}

export function createWavBlobUrl(base64: string): string {
  return URL.createObjectURL(createWavBlob(base64));
}

export function getWavDurationSeconds(base64: string): number {
  const bytes = base64ToUint8Array(base64);
  if (bytes.byteLength <= 44) return 0;
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const byteRate = view.getUint32(28, true) || 48000;
  const pcmBytes = bytes.byteLength - 44;
  return pcmBytes / byteRate;
}

/**
 * Concatenates multiple Gemini TTS WAV clips (each having a 44-byte RIFF header,
 * 24kHz mono 16-bit PCM) into one valid playable/downloadable WAV Blob.
 */
export function mergeWavBase64Clips(clips: string[]): Blob | null {
  if (clips.length === 0) return null;
  if (clips.length === 1) {
    return createWavBlob(clips[0]);
  }

  const decoded = clips.map(base64ToUint8Array);
  return mergeWavByteArrays(decoded);
}

/**
 * Concatenates multiple WAV Blobs (with identical sample rate / PCM format)
 * into one continuous WAV Blob, with optional silence padding between parts.
 */
export async function mergeWavBlobs(
  blobs: Blob[],
  silenceGapSec = 0.6
): Promise<Blob | null> {
  if (blobs.length === 0) return null;
  if (blobs.length === 1) return blobs[0];

  const buffers = await Promise.all(blobs.map((b) => b.arrayBuffer()));
  const arrays = buffers.map((buf) => new Uint8Array(buf));
  return mergeWavByteArrays(arrays, silenceGapSec);
}

function mergeWavByteArrays(
  decoded: Uint8Array[],
  silenceGapSec = 0
): Blob | null {
  if (decoded.length === 0) return null;
  const valid = decoded.filter((b) => b.byteLength > 44);
  if (valid.length === 0) return null;

  const firstHeader = valid[0].slice(0, 44);
  const headerView = new DataView(
    firstHeader.buffer,
    firstHeader.byteOffset,
    44
  );
  const sampleRate = headerView.getUint32(24, true) || 24000;
  const blockAlign = headerView.getUint16(32, true) || 2;
  const gapBytes =
    silenceGapSec > 0
      ? Math.round(sampleRate * silenceGapSec) * blockAlign
      : 0;

  const pcmChunks = valid.map((bytes) => bytes.slice(44));
  const totalPcmLength =
    pcmChunks.reduce((acc, c) => acc + c.byteLength, 0) +
    gapBytes * Math.max(0, pcmChunks.length - 1);

  const merged = new Uint8Array(44 + totalPcmLength);
  merged.set(firstHeader, 0);

  let offset = 44;
  for (let i = 0; i < pcmChunks.length; i++) {
    merged.set(pcmChunks[i], offset);
    offset += pcmChunks[i].byteLength;
    if (gapBytes > 0 && i < pcmChunks.length - 1) {
      // Zero-filled PCM silence between chapters
      offset += gapBytes;
    }
  }

  const view = new DataView(merged.buffer);
  view.setUint32(4, 36 + totalPcmLength, true);
  view.setUint32(40, totalPcmLength, true);

  return new Blob([merged.buffer], { type: "audio/wav" });
}

const IMA_INDEX_TABLE = [
  -1, -1, -1, -1, 2, 4, 6, 8, -1, -1, -1, -1, 2, 4, 6, 8,
];

const IMA_STEP_TABLE = [
  7, 8, 9, 10, 11, 12, 13, 14, 16, 17, 19, 21, 23, 25, 28, 31, 34, 37, 41, 45,
  50, 55, 60, 66, 73, 80, 88, 97, 107, 118, 130, 143, 157, 173, 190, 209, 230,
  253, 279, 307, 337, 371, 408, 449, 494, 544, 598, 658, 724, 796, 876, 963,
  1060, 1166, 1282, 1411, 1552, 1707, 1878, 2066, 2272, 2499, 2749, 3024, 3327,
  3660, 4026, 4428, 4871, 5358, 5894, 6484, 7132, 7845, 8630, 9493, 10442,
  11487, 12635, 13899, 15289, 16818, 18500, 20350, 22385, 24623, 27086, 29794,
  32767,
];

export interface CompactAdpcmAudio {
  sampleRate: number;
  sampleCount: number;
  base64: string;
}

/**
 * Compresses a 16-bit mono PCM WAV Blob into 16kHz 4-bit IMA ADPCM (~6x smaller)
 * for embedding inside standalone offline interactive HTML classrooms.
 */
export async function encodeWavBlobToCompactAdpcm(
  wavBlob: Blob,
  targetSampleRate = 16000
): Promise<CompactAdpcmAudio | null> {
  const buf = await wavBlob.arrayBuffer();
  if (buf.byteLength <= 44) return null;

  const view = new DataView(buf);
  const srcRate = view.getUint32(24, true) || 24000;
  const channels = view.getUint16(22, true) || 1;
  const bitsPerSample = view.getUint16(34, true) || 16;
  if (bitsPerSample !== 16) return null;

  const totalFrames = Math.floor((buf.byteLength - 44) / (2 * channels));
  if (totalFrames <= 0) return null;

  // Extract mono Int16 samples
  const mono = new Int16Array(totalFrames);
  let byteOffset = 44;
  for (let i = 0; i < totalFrames; i++) {
    if (channels === 1) {
      mono[i] = view.getInt16(byteOffset, true);
      byteOffset += 2;
    } else {
      let sum = 0;
      for (let ch = 0; ch < channels; ch++) {
        sum += view.getInt16(byteOffset + ch * 2, true);
      }
      mono[i] = Math.round(sum / channels);
      byteOffset += channels * 2;
    }
  }

  // Light low-pass + linear resample to targetSampleRate when downsampling
  const outRate = Math.min(srcRate, targetSampleRate);
  let samples: Int16Array;
  if (outRate < srcRate) {
    const outLen = Math.max(1, Math.floor((totalFrames * outRate) / srcRate));
    samples = new Int16Array(outLen);
    const ratio = srcRate / outRate;
    for (let i = 0; i < outLen; i++) {
      const pos = i * ratio;
      const idx = Math.floor(pos);
      const frac = pos - idx;
      const s0 = mono[Math.max(0, idx - 1)];
      const s1 = mono[Math.min(totalFrames - 1, idx)];
      const s2 = mono[Math.min(totalFrames - 1, idx + 1)];
      const s3 = mono[Math.min(totalFrames - 1, idx + 2)];
      // Smoothed linear interpolation to prevent aliasing on sibilants
      const a = 0.25 * s0 + 0.5 * s1 + 0.25 * s2;
      const b = 0.25 * s1 + 0.5 * s2 + 0.25 * s3;
      const val = a + (b - a) * frac;
      samples[i] = val > 32767 ? 32767 : val < -32768 ? -32768 : Math.round(val);
    }
  } else {
    samples = mono;
  }

  // Encode 4-bit IMA ADPCM (2 nibbles per byte)
  const outBytes = new Uint8Array(Math.ceil(samples.length / 2));
  let predictor = 0;
  let stepIndex = 0;
  let step = IMA_STEP_TABLE[0];

  for (let i = 0; i < samples.length; i++) {
    let diff = samples[i] - predictor;
    let sign = 0;
    if (diff < 0) {
      sign = 8;
      diff = -diff;
    }

    let delta = 0;
    let tempStep = step;
    if (diff >= tempStep) {
      delta |= 4;
      diff -= tempStep;
    }
    tempStep >>= 1;
    if (diff >= tempStep) {
      delta |= 2;
      diff -= tempStep;
    }
    tempStep >>= 1;
    if (diff >= tempStep) {
      delta |= 1;
    }

    const nibble = delta | sign;

    // Reconstruct predictor identically to decoder
    let vpdiff = step >> 3;
    if (delta & 4) vpdiff += step;
    if (delta & 2) vpdiff += step >> 1;
    if (delta & 1) vpdiff += step >> 2;
    predictor += sign ? -vpdiff : vpdiff;
    if (predictor > 32767) predictor = 32767;
    else if (predictor < -32768) predictor = -32768;

    stepIndex += IMA_INDEX_TABLE[nibble];
    if (stepIndex < 0) stepIndex = 0;
    else if (stepIndex > 88) stepIndex = 88;
    step = IMA_STEP_TABLE[stepIndex];

    const byteIdx = i >> 1;
    if ((i & 1) === 0) {
      outBytes[byteIdx] = nibble & 0x0f;
    } else {
      outBytes[byteIdx] |= (nibble & 0x0f) << 4;
    }
  }

  return {
    sampleRate: outRate,
    sampleCount: samples.length,
    base64: uint8ArrayToBase64(outBytes),
  };
}
