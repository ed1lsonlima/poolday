// Fotos do anúncio: as mesmas regras da pasta no banco (JPG, PNG ou WebP, até 10 MB, na pasta do próprio anfitrião).
const EXTENSIONS = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp' }
export const PHOTO_ACCEPT = Object.keys(EXTENSIONS).join(',')

export function photoFileError(file) {
  if (!EXTENSIONS[file.type]) return 'Use JPG, PNG ou WebP.'
  if (file.size > 10 * 1024 * 1024) return 'A foto deve ter no máximo 10 MB.'
  return null
}

export const newPhotoPath = (userId, file) => `${userId}/${crypto.randomUUID()}.${EXTENSIONS[file.type]}`
