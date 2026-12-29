import { z } from 'zod'

/** Lines on a square. Every line is x, y, x, y, … and every number is from 0 to 255. */
export type Drawing = number[][]

/** What fits in one move. `DrawPad` keeps to it by itself. */
export const DRAWING_LIMITS = { lines: 120, numbers: 6000 } as const

/** The input of a move that sends a drawing: `input: z.object({ picture: drawing })`. */
export const drawing = z
  .array(z.array(z.int().min(0).max(255)).min(2).max(DRAWING_LIMITS.numbers).refine((line) => line.length % 2 === 0))
  .max(DRAWING_LIMITS.lines)
  .refine((lines) => lines.reduce((n, line) => n + line.length, 0) <= DRAWING_LIMITS.numbers)
