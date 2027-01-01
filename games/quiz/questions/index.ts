import { topics, type NumberQuestion, type Question, type Topic } from './types.ts'
// PLACEHOLDER until the questions are written
export const bank = Object.fromEntries(topics.map((t) => [t, [1, 2, 3].flatMap((level) => Array.from({ length: 8 }, (_, i) => ({ id: `${t}-${level}${i}`, level, ask: `Въпрос ${i} за ${t}, ниво ${level}?`, right: 'Верен отговор', wrong: ['Грешен първи', 'Грешен втори', 'Грешен трети'], note: 'Една бележка за после.', wiki: 'en:Quiz' })))])) as unknown as Record<Topic, readonly Question[]>
export const numbers: readonly NumberQuestion[] = Array.from({ length: 20 }, (_, i) => ({ id: `n-${i}`, ask: `Колко е ${i} пъти 50?`, answer: i * 50, unit: 'броя', wiki: 'en:Number' }))
