import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { removeVideo, uploadVideo, videoFileError, videoPath, videoSize } from '../src/lib/propertyVideo.js'

test('vídeo é reduzido mantendo a proporção e nunca aumenta', () => {
  assert.deepEqual(videoSize(3840, 2160), { width: 1280, height: 720 })
  assert.deepEqual(videoSize(1080, 1920), { width: 720, height: 1280 })
  assert.deepEqual(videoSize(640, 361), { width: 640, height: 360 })
})

test('recusa arquivo que não é vídeo, e aceita .mov sem tipo informado', () => {
  assert.equal(videoFileError({ type: 'video/mp4', size: 10, name: 'a.mp4' }), null)
  assert.equal(videoFileError({ type: '', size: 10, name: 'IMG_1.MOV' }), null)
  assert.match(videoFileError({ type: 'image/png', size: 10, name: 'a.png' }), /não é um vídeo/)
  assert.match(videoFileError({ type: 'video/mp4', size: 2 ** 31, name: 'a.mp4' }), /grande demais/)
})

test('envio usa a pasta do anfitrião e a limpeza ignora endereço de fora', async () => {
  const calls = []
  const bucket = { upload: async path => { calls.push(path); return {} }, remove: async paths => { calls.push(paths) }, getPublicUrl: path => ({ data: { publicUrl: `https://x.supabase.co/storage/v1/object/public/property-videos/${path}` } }) }
  const supabase = { storage: { from: () => bucket } }
  const url = await uploadVideo(supabase, 'dono', new Blob(['x']))
  assert.match(calls[0], /^dono\/[0-9a-f-]{36}\.mp4$/)
  assert.equal(videoPath(url), calls[0])
  await removeVideo(supabase, 'https://youtube.com/x')
  await removeVideo(supabase, null)
  assert.equal(calls.length, 1)
  await removeVideo(supabase, url)
  assert.deepEqual(calls[1], [calls[0]])
})

test('vídeo passa pelos mesmos caminhos das fotos: rascunho, edição, análise e anúncio', () => {
  const read = file => readFileSync(new URL(`../${file}`, import.meta.url), 'utf8')
  assert.match(read('src/pages/OnboardingWizard.jsx'), /video_url: videoUrl/)
  assert.match(read('src/pages/NewProperty.jsx'), /video_url: videoUrl/)
  assert.match(read('src/components/admin/AdminPanel.jsx'), /propertyDetail\.video_url/)
  assert.match(read('src/pages/PropertyDetail.jsx'), /property\.video_url/)
})
