import type { FilmSeen } from '../../api/films'
import { plural } from '../../lib/plural'
import type { Recap } from './recap'

export const COLLAGE = { width: 1080, height: 1350 }

const MARGIN = 60
const GAP = 12
const TOP = 210
const BOTTOM = 130
const COLORS = { house: '#16131c', velvet: '#4a1e2c', screen: '#eee7d7', brass: '#d6a94f' }
const DISPLAY = '"Big Shoulders Display Variable", "Arial Narrow", sans-serif'
const TEXT = '"Atkinson Hyperlegible Next Variable", system-ui, sans-serif'

export type Grid = { columns: number; rows: number; width: number; height: number }

/** The largest 2:3 posters that fit `count` of them in the space. */
export function fitGrid(count: number, width: number, height: number, gap: number): Grid {
  let best: Grid = { columns: 1, rows: Math.max(count, 1), width: 0, height: 0 }
  for (let columns = 1; columns <= count; columns++) {
    const rows = Math.ceil(count / columns)
    const byWidth = (width - gap * (columns - 1)) / columns
    const byHeight = ((height - gap * (rows - 1)) / rows) * (2 / 3)
    const size = Math.floor(Math.min(byWidth, byHeight))
    if (size > best.width) best = { columns, rows, width: size, height: Math.floor(size * 1.5) }
  }
  return best
}

/** Draw the year's posters as one picture. It leaves money out, since it's made for sharing. */
export async function drawCollage(canvas: HTMLCanvasElement, recap: Recap): Promise<void> {
  const context = canvas.getContext('2d')
  if (!context) return
  const [posters] = await Promise.all([
    Promise.all(recap.films.map(loadPoster)),
    document.fonts.load(`700 100px ${DISPLAY}`),
    document.fonts.load(`400 30px ${TEXT}`),
  ])
  const { width, height } = COLLAGE
  context.fillStyle = COLORS.house
  context.fillRect(0, 0, width, height)
  context.textBaseline = 'alphabetic'
  context.fillStyle = COLORS.screen
  context.font = `700 112px ${DISPLAY}`
  context.fillText(`My ${recap.year} in movies`, MARGIN, 150, width - MARGIN * 2)

  const space = { width: width - MARGIN * 2, height: height - TOP - BOTTOM }
  const grid = fitGrid(recap.films.length, space.width, space.height, GAP)
  const top = TOP + (space.height - (grid.height * grid.rows + GAP * (grid.rows - 1))) / 2
  recap.films.forEach((film, i) => {
    const row = Math.floor(i / grid.columns)
    const inRow = Math.min(grid.columns, recap.films.length - row * grid.columns)
    const left = (width - (inRow * grid.width + (inRow - 1) * GAP)) / 2
    const x = left + (i % grid.columns) * (grid.width + GAP)
    const y = top + row * (grid.height + GAP)
    context.save()
    context.beginPath()
    context.roundRect(x, y, grid.width, grid.height, 6)
    context.clip()
    const poster = posters[i]
    if (poster) cover(context, poster, x, y, grid.width, grid.height)
    else titleCard(context, film.title, x, y, grid.width, grid.height)
    context.restore()
  })

  const hours = Math.round(recap.minutes / 60)
  context.font = `600 52px ${DISPLAY}`
  context.fillStyle = COLORS.brass
  const line = [plural(recap.figures.movies, 'movie'), hours > 0 && `${plural(hours, 'hour')} in the dark`]
  context.fillText(line.filter(Boolean).join(', '), MARGIN, height - 55, width - MARGIN * 2)
}

/** Save the picture as a PNG. */
export function saveCollage(canvas: HTMLCanvasElement, year: number) {
  canvas.toBlob((blob) => {
    if (!blob) return
    const link = document.createElement('a')
    link.href = URL.createObjectURL(blob)
    link.download = `my-${year}-in-movies.png`
    link.click()
    setTimeout(() => URL.revokeObjectURL(link.href), 10_000)
  }, 'image/png')
}

/** The poster, or null when there isn't one or it won't load. */
async function loadPoster(film: FilmSeen): Promise<HTMLImageElement | null> {
  if (!film.poster_url) return null
  const image = new Image()
  image.src = film.poster_url
  try {
    await image.decode()
    return image
  } catch {
    return null
  }
}

type Context = CanvasRenderingContext2D

/** Fill the box with the picture, cropping what doesn't fit. */
function cover(context: Context, image: HTMLImageElement, x: number, y: number, w: number, h: number) {
  const scale = Math.max(w / image.naturalWidth, h / image.naturalHeight)
  const sw = w / scale
  const sh = h / scale
  const sx = (image.naturalWidth - sw) / 2
  const sy = (image.naturalHeight - sh) / 2
  context.drawImage(image, sx, sy, sw, sh, x, y, w, h)
}

function titleCard(context: Context, title: string, x: number, y: number, w: number, h: number) {
  const size = Math.max(14, w / 6)
  context.fillStyle = COLORS.velvet
  context.fillRect(x, y, w, h)
  context.fillStyle = COLORS.screen
  context.font = `700 ${size}px ${DISPLAY}`
  const lines: string[] = []
  for (const word of title.split(' ')) {
    const joined = lines.length > 0 ? `${lines.at(-1)} ${word}` : word
    if (lines.length > 0 && context.measureText(joined).width <= w * 0.84) lines[lines.length - 1] = joined
    else lines.push(word)
  }
  const shown = lines.slice(0, 6)
  shown.forEach((line, i) =>
    context.fillText(line, x + w * 0.08, y + h - w * 0.1 - (shown.length - 1 - i) * size, w * 0.84),
  )
}
