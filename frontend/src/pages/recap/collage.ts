import { COLORS, cover, DISPLAY, fontsReady, loadPoster, titleCard } from '../../lib/draw'
import { plural } from '../../lib/plural'
import type { Recap } from './recap'

export const COLLAGE = { width: 1080, height: 1350 }

const MARGIN = 60
const GAP = 12
const TOP = 210
const BOTTOM = 130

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
    Promise.all(recap.films.map((film) => loadPoster(film.poster_url))),
    fontsReady(),
  ])
  const { width, height } = COLLAGE
  context.fillStyle = COLORS.house
  context.fillRect(0, 0, width, height)
  context.textBaseline = 'alphabetic'
  context.fillStyle = COLORS.screen
  context.font = `700 112px ${DISPLAY}`
  context.fillText(`My ${recap.year} at the theater`, MARGIN, 150, width - MARGIN * 2)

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
  const line = [plural(recap.figures.movies, 'visit'), hours > 0 && `${plural(hours, 'hour')} in the dark`]
  context.fillText(line.filter(Boolean).join(', '), MARGIN, height - 55, width - MARGIN * 2)
}
