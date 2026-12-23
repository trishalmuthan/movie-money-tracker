/** plural(2, 'movie') → "2 movies"; give the plural when it isn't just an s. */
export const plural = (n: number, word: string, many = `${word}s`) => `${n} ${n === 1 ? word : many}`
