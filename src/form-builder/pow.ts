import { createHash, createHmac, randomBytes, timingSafeEqual } from 'node:crypto'

/**
 * Proof of work, without a captcha service or a dependency. Before a form is
 * sent, the browser has to find a number whose SHA-256 with the challenge has
 * `bits` leading zero bits. A person doesn't notice; a program sending
 * thousands of forms pays for each one. The challenge is signed, so the
 * server keeps no state until a proof is used, and each proof works once.
 */

/** About 65 000 hashes on average: well under a second in a current browser. */
export const POW_BITS = 16
/** Minutes a challenge can be used. Typing a long message takes a while. */
export const POW_VALID_FOR = 60
/** Used proofs remembered. A restart forgets them, which lets through at most the hour before. */
export const MAX_USED_PROOFS = 10_000

export interface Challenge { salt: string; bits: number; expires: number; signature: string }
export interface Proof extends Challenge { nonce: number }

const key = (secret: string) => createHmac('sha256', secret).update('payload-puck/form-builder/pow').digest()
const sign = (secret: string, c: Omit<Challenge, 'signature'>) =>
  createHmac('sha256', key(secret)).update(`${c.salt}.${c.bits}.${c.expires}`).digest('hex')

export function createChallenge(secret: string, now = Date.now()): Challenge {
  const challenge = { salt: randomBytes(16).toString('hex'), bits: POW_BITS, expires: now + POW_VALID_FOR * 60_000 }
  return { ...challenge, signature: sign(secret, challenge) }
}

/** Leading zero bits of a digest. Shared with the browser's solver by definition, not by code. */
export function leadingZeroBits(bytes: Uint8Array): number {
  let bits = 0
  for (const byte of bytes) {
    if (byte === 0) { bits += 8; continue }
    return bits + Math.clz32(byte) - 24
  }
  return bits
}

const used = new Map<string, number>()
function useOnce(salt: string, expires: number, now: number): boolean {
  if (used.has(salt)) return false
  if (used.size >= MAX_USED_PROOFS) {
    for (const [s, e] of used) if (e < now) used.delete(s)
    // Still full of live proofs: forget the oldest rather than refuse everyone.
    while (used.size >= MAX_USED_PROOFS) used.delete(used.keys().next().value as string)
  }
  used.set(salt, expires)
  return true
}

/** Whether the work was done for a challenge this server signed, in time, and for the first time. */
export function verifyProof(secret: string, proof: unknown, now = Date.now()): boolean {
  if (!proof || typeof proof !== 'object') return false
  const { salt, bits, expires, signature, nonce } = proof as Partial<Proof>
  if (typeof salt !== 'string' || !/^[0-9a-f]{32}$/.test(salt) || bits !== POW_BITS || typeof expires !== 'number' || expires < now ||
      typeof signature !== 'string' || !/^[0-9a-f]{64}$/.test(signature) || !Number.isSafeInteger(nonce) || nonce! < 0) return false
  const expected = Buffer.from(sign(secret, { salt, bits, expires }), 'hex')
  if (!timingSafeEqual(expected, Buffer.from(signature, 'hex'))) return false
  if (leadingZeroBits(createHash('sha256').update(`${salt}:${nonce}`).digest()) < bits) return false
  return useOnce(salt, expires, now)
}
