/** Where each photo is, by the name of its file. Nothing in here says which piece belongs to which photo, or what's on it. */
const files = import.meta.glob<string>('./pictures/*.webp', { eager: true, query: '?url', import: 'default' })

export const photoUrl = (name: string): string | undefined => files[`./pictures/${name}.webp`]
