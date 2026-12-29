import { expect, test } from 'bun:test'
import { leadsTo } from '../src/home.ts'

test.each(['localhost:11434', 'http://127.0.0.1:1234/v1', '192.168.1.10:8080', 'http://10.0.0.5', '172.16.0.1', '172.31.9.9', 'mybox:8080', 'http://box.local/v1', 'http://[::1]:8080', 'http://[fd12::1]'])('%s stays at home', (typed) => {
  expect(leadsTo(typed)?.home).toBe(true)
})

test.each(['https://openrouter.ai/api/v1', 'api.deepseek.com', '172.32.0.1', '100.100.1.1', '8.8.8.8', '192.169.1.1', 'box.tail1234.ts.net', 'http://192.168.1.10.evil.example', 'localhost.evil.example', 'http://[2001:db8::1]', '10.evil.example'])('%s may be anywhere', (typed) => {
  expect(leadsTo(typed)?.home).toBe(false)
})

test('nothing yet', () => {
  for (const typed of ['', '  ', 'http://', 'two words']) expect(leadsTo(typed)).toBeNull()
})
