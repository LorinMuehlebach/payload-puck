'use client'

/** The browser's half of the proof of work, see pow.ts. */
interface Challenge { salt: string; bits: number; expires: number; signature: string }

function zeroBits(bytes: Uint8Array) {
  let bits = 0
  for (const byte of bytes) {
    if (byte === 0) { bits += 8; continue }
    return bits + Math.clz32(byte) - 24
  }
  return bits
}

/** Fetches a challenge and finds a nonce. Gives up after 64 times the expected work. */
export async function solveChallenge(url: string): Promise<string> {
  const response = await fetch(url, { cache: 'no-store', credentials: 'omit' })
  if (!response.ok) throw new Error('No challenge')
  const challenge = await response.json() as Challenge
  const encoder = new TextEncoder()
  const limit = 2 ** challenge.bits * 64
  for (let nonce = 0; nonce < limit; nonce++) {
    const digest = new Uint8Array(await crypto.subtle.digest('SHA-256', encoder.encode(`${challenge.salt}:${nonce}`)))
    if (zeroBits(digest) >= challenge.bits) return JSON.stringify({ ...challenge, nonce })
  }
  throw new Error('The challenge took too long.')
}
