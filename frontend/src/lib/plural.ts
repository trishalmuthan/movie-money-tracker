/** plural(2, 'movie') → "2 movies" */
export const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? '' : 's'}`
