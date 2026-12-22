// Shared by the pictures you can save. They're drawn in the browser and sent nowhere.

export const COLORS = { house: '#16131c', velvet: '#4a1e2c', screen: '#eee7d7', brass: '#d6a94f' }
export const DISPLAY = '"Big Shoulders Display Variable", "Arial Narrow", sans-serif'
export const TEXT = '"Atkinson Hyperlegible Next Variable", system-ui, sans-serif'

type Context = CanvasRenderingContext2D

/** A canvas doesn't wait for fonts by itself, so ask for them first. */
export const fontsReady = () =>
  Promise.all([
    document.fonts.load(`700 100px ${DISPLAY}`),
    document.fonts.load(`400 30px ${TEXT}`),
  ])

/** The poster, or null when there isn't one or it won't load. */
export async function loadPoster(url: string | null): Promise<HTMLImageElement | null> {
  if (!url) return null
  const image = new Image()
  image.src = url
  try {
    await image.decode()
    return image
  } catch {
    return null
  }
}

/** Fill the box with the picture, cropping what doesn't fit. */
export function cover(
  context: Context,
  image: HTMLImageElement,
  x: number,
  y: number,
  w: number,
  h: number,
) {
  const scale = Math.max(w / image.naturalWidth, h / image.naturalHeight)
  const sw = w / scale
  const sh = h / scale
  const sx = (image.naturalWidth - sw) / 2
  const sy = (image.naturalHeight - sh) / 2
  context.drawImage(image, sx, sy, sw, sh, x, y, w, h)
}

/** Break text into lines no wider than `width`, in the current font. */
export function wrap(context: Context, text: string, width: number): string[] {
  const lines: string[] = []
  for (const word of text.split(' ')) {
    const joined = lines.length > 0 ? `${lines.at(-1)} ${word}` : word
    if (lines.length > 0 && context.measureText(joined).width <= width) {
      lines[lines.length - 1] = joined
    } else lines.push(word)
  }
  return lines
}

/** What stands in for a missing poster. */
export function titleCard(
  context: Context,
  title: string,
  x: number,
  y: number,
  w: number,
  h: number,
) {
  const size = Math.max(14, w / 6)
  context.fillStyle = COLORS.velvet
  context.fillRect(x, y, w, h)
  context.fillStyle = COLORS.screen
  context.font = `700 ${size}px ${DISPLAY}`
  const shown = wrap(context, title, w * 0.84).slice(0, 6)
  shown.forEach((line, i) =>
    context.fillText(line, x + w * 0.08, y + h - w * 0.1 - (shown.length - 1 - i) * size, w * 0.84),
  )
}

/** Save the picture as a PNG. */
export function savePicture(canvas: HTMLCanvasElement, name: string) {
  canvas.toBlob((blob) => {
    if (!blob) return
    const link = document.createElement('a')
    link.href = URL.createObjectURL(blob)
    link.download = `${name}.png`
    link.click()
    setTimeout(() => URL.revokeObjectURL(link.href), 10_000)
  }, 'image/png')
}
