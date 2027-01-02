import { expect, test } from 'bun:test'
import { findHomeAddress, homeAddress, taken } from '../src/network.ts'

const v4 = (address: string, internal = false) => ({ address, family: 'IPv4', internal })
const v6 = (address: string) => ({ address, family: 'IPv6', internal: false })

test('the Wi-Fi, not what else a computer has', () => {
  const laptop = {
    lo: [v4('127.0.0.1', true)],
    docker0: [v4('172.17.0.1')],
    'br-0a1b2c': [v4('172.18.0.1')],
    tailscale0: [v4('100.101.102.103')],
    wlp3s0: [v6('fe80::1'), v4('192.168.1.23')],
  }
  expect(homeAddress(laptop, null)).toBe('192.168.1.23')
  expect(homeAddress({ 'vEthernet (WSL (Hyper-V firewall))': [v4('172.28.0.1')], 'Wi-Fi': [v4('10.0.0.7')] }, null)).toBe('10.0.0.7')
  expect(homeAddress({ utun4: [v4('10.8.0.2')], en0: [v4('172.20.10.2')] }, '10.8.0.2')).toBe('172.20.10.2')
})

test('with a cable and Wi-Fi, the one that leads outside', () => {
  const both = { eth0: [v4('192.168.0.5')], wlan0: [v4('10.0.0.5')] }
  expect(homeAddress(both, '10.0.0.5')).toBe('10.0.0.5')
  expect(homeAddress(both, null)).toBe('192.168.0.5')
})

test('never an address the whole internet can reach, or none at all', () => {
  for (const address of ['203.0.113.9', '100.64.0.1', '169.254.10.10', '172.32.0.1', '192.169.0.1']) {
    expect(homeAddress({ eth0: [v4(address)] }, address)).toBeNull()
  }
  expect(homeAddress({}, null)).toBeNull()
  expect(homeAddress({ lo: undefined }, null)).toBeNull()
})

test('asking this computer itself works', async () => {
  const address = await findHomeAddress()
  if (address !== null) expect(address).toMatch(/^(192\.168|10|172)\./)
})

test('a port somebody else uses, on either kind of localhost', async () => {
  for (const hostname of ['127.0.0.1', '::1']) {
    let s
    try {
      s = Bun.serve({ hostname, port: 0, fetch: () => new Response() })
    } catch {
      continue // no IPv6 here
    }
    const port = s.port!
    expect(await taken(port)).toBe(true)
    await s.stop(true)
    expect(await taken(port)).toBe(false)
  }
})
