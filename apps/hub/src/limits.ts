/** Counts something per key in a sliding window, and says when it's too much. */
export class Limit {
  private readonly hits = new Map<string, number[]>()
  private readonly max: number
  private readonly windowMs: number
  /** More keys than this and the oldest are forgotten, so nobody can fill the memory. */
  private readonly maxKeys = 10_000

  constructor(max: number, windowMs: number) {
    this.max = max
    this.windowMs = windowMs
  }

  /** Whether `key` has used up its tries. */
  full(key: string, now: number): boolean {
    return this.recent(key, now).length >= this.max
  }

  add(key: string, now: number): void {
    const recent = this.recent(key, now)
    recent.push(now)
    this.hits.delete(key)
    this.hits.set(key, recent)
    if (this.hits.size > this.maxKeys) this.hits.delete(this.hits.keys().next().value!)
  }

  private recent(key: string, now: number): number[] {
    return (this.hits.get(key) ?? []).filter((t) => now - t < this.windowMs)
  }
}

/** Allows a steady rate with a short burst, for messages on one connection. */
export class Bucket {
  private tokens: number
  private at: number
  private readonly perSecond: number
  private readonly burst: number

  constructor(perSecond: number, burst: number, now: number) {
    this.perSecond = perSecond
    this.burst = burst
    this.tokens = burst
    this.at = now
  }

  take(now: number): boolean {
    this.tokens = Math.min(this.burst, this.tokens + ((now - this.at) / 1000) * this.perSecond)
    this.at = now
    if (this.tokens < 1) return false
    this.tokens--
    return true
  }
}
