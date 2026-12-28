/** Randomness that comes from a seed, so the same game can be played again. */
export type Random = {
  /** A number from 0 up to, but not including, 1. */
  next(): number
  /** A whole number from min to max, both included. */
  int(min: number, max: number): number
  /** One item of a list that isn't empty. */
  pick<T>(list: readonly T[]): T
  /** A shuffled copy. */
  shuffle<T>(list: readonly T[]): T[]
}

/** Four 32-bit numbers. Plain JSON, so it can be saved with the room. */
export type Seed = [number, number, number, number]

/** sfc32. It writes its progress back into `seed`, so saving the seed saves the place in the sequence. */
export function createRandom(seed: Seed): Random {
  const next = () => {
    let [a, b, c, d] = seed
    const t = (((a + b) | 0) + d) | 0
    d = (d + 1) | 0
    a = b ^ (b >>> 9)
    b = (c + (c << 3)) | 0
    c = (c << 21) | (c >>> 11)
    c = (c + t) | 0
    seed[0] = a
    seed[1] = b
    seed[2] = c
    seed[3] = d
    return (t >>> 0) / 4294967296
  }
  const int = (min: number, max: number) => {
    if (!Number.isInteger(min) || !Number.isInteger(max) || max < min) throw new Error(`int(${min}, ${max}) has no answer`)
    return min + Math.floor(next() * (max - min + 1))
  }
  return {
    next,
    int,
    pick(list) {
      if (list.length === 0) throw new Error('pick() from an empty list')
      return list[int(0, list.length - 1)]!
    },
    shuffle(list) {
      const out = [...list]
      for (let i = out.length - 1; i > 0; i--) {
        const j = int(0, i)
        ;[out[i], out[j]] = [out[j]!, out[i]!]
      }
      return out
    },
  }
}

/** A seed from one number, for tests. Real games get theirs from the hub. */
export function seedFrom(n: number): Seed {
  const seed: Seed = [n | 0, 0x9e3779b9 | 0, 0x243f6a88 | 0, 1]
  const random = createRandom(seed)
  for (let i = 0; i < 15; i++) random.next()
  return seed
}
