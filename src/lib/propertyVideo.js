// Vídeo opcional do anúncio. O arquivo original nunca sai do aparelho: o site gera uma cópia menor,
// em MP4 e sem os dados escondidos (local, data e aparelho), que poderiam revelar o endereço.
export const VIDEO_BUCKET = 'property-videos'
export const VIDEO_MAX_SECONDS = 60
export const VIDEO_MAX_SIDE = 1280
const INPUT_LIMIT = 1024 * 1024 * 1024
const OUTPUT_LIMIT = 30 * 1024 * 1024 // o mesmo limite da pasta no banco

export class VideoError extends Error {}

export function videoFileError(file) {
  if (!file) return 'Escolha um vídeo.'
  const isVideo = file.type?.startsWith('video/') || /\.(mp4|mov|m4v|webm|3gp|mkv)$/i.test(file.name || '')
  if (!isVideo) return 'Esse arquivo não é um vídeo.'
  if (file.size > INPUT_LIMIT) return 'Esse vídeo é grande demais. Escolha um mais curto.'
  return null
}

// Mantém a proporção, sem aumentar vídeo pequeno. O formato exige medidas pares.
export function videoSize(width, height, maxSide = VIDEO_MAX_SIDE) {
  const scale = Math.min(1, maxSide / Math.max(width, height))
  const even = value => Math.max(2, Math.floor(value * scale / 2 + 1e-6) * 2)
  return { width: even(width), height: even(height) }
}

// Caminho dentro da pasta de vídeos, ou null se o endereço não for de lá.
export function videoPath(url) {
  const marker = `/object/public/${VIDEO_BUCKET}/`
  const index = String(url || '').indexOf(marker)
  return index < 0 ? null : url.slice(index + marker.length)
}

const UNSUPPORTED = 'Não foi possível preparar esse vídeo neste aparelho. Tente outro vídeo ou atualize o navegador. Você também pode continuar sem vídeo.'

export async function prepareVideo(file, { onProgress, signal } = {}) {
  const invalid = videoFileError(file)
  if (invalid) throw new VideoError(invalid)
  // Só baixa a biblioteca quando alguém realmente escolhe um vídeo.
  const { ALL_FORMATS, BlobSource, BufferTarget, Conversion, Input, Mp4OutputFormat, Output, Quality } = await import('mediabunny')
  let input
  try {
    input = new Input({ source: new BlobSource(file), formats: ALL_FORMATS })
    const track = await input.getPrimaryVideoTrack()
    if (!track) throw new VideoError(UNSUPPORTED)
    const size = videoSize(await track.getDisplayWidth(), await track.getDisplayHeight())
    const trimmed = await input.computeDuration() > VIDEO_MAX_SECONDS + 0.5
    const output = new Output({ format: new Mp4OutputFormat(), target: new BufferTarget() })
    const conversion = await Conversion.init({
      input, output, tracks: 'primary', tags: {}, showWarnings: false,
      video: { ...size, fit: 'contain', codec: 'avc', quality: new Quality({ bitrate: 2_000_000 }), forceTranscode: true, allowTransformationMetadata: false },
      audio: { codec: 'aac' },
      ...(trimmed && { trim: { start: 0, end: VIDEO_MAX_SECONDS } }),
    })
    if (!conversion.isValid || !conversion.utilizedTracks.some(item => item.type === 'video')) throw new VideoError(UNSUPPORTED)
    if (signal?.aborted) throw new DOMException('Cancelado', 'AbortError')
    const cancel = () => { conversion.cancel().catch(() => {}) }
    signal?.addEventListener('abort', cancel, { once: true })
    conversion.onProgress = value => onProgress?.(Math.min(99, Math.round(value * 100)))
    try { await conversion.execute() }
    finally { signal?.removeEventListener('abort', cancel) }
    const blob = new Blob([output.target.buffer], { type: 'video/mp4' })
    if (blob.size > OUTPUT_LIMIT) throw new VideoError('O vídeo ainda ficou grande demais. Escolha um mais curto.')
    return { blob, trimmed, muted: conversion.discardedTracks.some(item => item.track.type === 'audio') }
  } catch (error) {
    if (signal?.aborted) throw new DOMException('Cancelado', 'AbortError')
    if (error instanceof VideoError) throw error
    throw new VideoError(UNSUPPORTED, { cause: error })
  } finally { input?.dispose?.() }
}

export async function uploadVideo(supabase, userId, blob) {
  const path = `${userId}/${crypto.randomUUID()}.mp4`
  const { error } = await supabase.storage.from(VIDEO_BUCKET).upload(path, blob, { contentType: 'video/mp4', cacheControl: '31536000' })
  if (error) throw new VideoError('Não foi possível enviar o vídeo. Confira a internet e tente de novo.')
  return supabase.storage.from(VIDEO_BUCKET).getPublicUrl(path).data.publicUrl
}

// Limpeza sem travar a tela. O banco recusa apagar vídeo que ainda está em um anúncio.
export async function removeVideo(supabase, url) {
  const path = videoPath(url)
  if (!path) return
  try { await supabase.storage.from(VIDEO_BUCKET).remove([path]) } catch { /* fica para depois */ }
}
