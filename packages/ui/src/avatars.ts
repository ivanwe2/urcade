/** Emoji for now, drawn characters later. No wolf: that would be unkind in Mafia. */
export const avatars = {
  fox: '🦊', bear: '🐻', owl: '🦉', cat: '🐱', frog: '🐸', panda: '🐼', lion: '🦁', tiger: '🐯',
  koala: '🐨', monkey: '🐵', pig: '🐷', rabbit: '🐰', penguin: '🐧', octopus: '🐙', unicorn: '🦄', shark: '🦈',
  hedgehog: '🦔', turtle: '🐢', chicken: '🐔', snail: '🐌', crab: '🦀', dragon: '🐲', bee: '🐝', whale: '🐳',
} as const satisfies Record<string, string>

export type AvatarId = keyof typeof avatars
export const avatarIds = Object.keys(avatars) as AvatarId[]

/** Far enough apart to tell people by colour, and always together with the emoji and the name. */
const hues = [28, 200, 130, 330, 265, 55, 175, 5, 230, 95, 300, 155]

/** A person's colour, by their seat, so two people never get the same one in a normal group. */
export function hueOf(seat: string): number {
  return hues[(Number(seat.replace(/\D/g, '')) || 0) % hues.length]!
}

export function emojiOf(avatar: string): string {
  return (avatars as Record<string, string>)[avatar] ?? '🙂'
}
