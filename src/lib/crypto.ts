// Web Crypto helpers — works in Cloudflare Workers (no Node crypto).

export async function sha256(input: string): Promise<string> {
  const buf = new TextEncoder().encode(input)
  const hash = await crypto.subtle.digest('SHA-256', buf)
  return [...new Uint8Array(hash)].map(b => b.toString(16).padStart(2, '0')).join('')
}

export async function hashPassword(password: string, saltHex?: string): Promise<string> {
  const salt = saltHex ? hexToBytes(saltHex) : crypto.getRandomValues(new Uint8Array(16))
  const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(password), { name: 'PBKDF2' }, false, ['deriveBits'])
  const bits = await crypto.subtle.deriveBits({ name: 'PBKDF2', salt, iterations: 100_000, hash: 'SHA-256' }, key, 256)
  return `${bytesToHex(salt)}:${bytesToHex(new Uint8Array(bits))}`
}

export async function verifyPassword(password: string, stored: string): Promise<boolean> {
  const [saltHex] = stored.split(':')
  if (!saltHex) return false
  return timingSafeEqual(await hashPassword(password, saltHex), stored)
}

export function passwordIsStrong(pw: string): { ok: boolean; reason?: string } {
  if (pw.length < 8) return { ok: false, reason: 'At least 8 characters required.' }
  if (!/[a-z]/.test(pw)) return { ok: false, reason: 'Add a lowercase letter.' }
  if (!/[A-Z]/.test(pw)) return { ok: false, reason: 'Add an uppercase letter.' }
  if (!/[0-9]/.test(pw)) return { ok: false, reason: 'Add a number.' }
  if (!/[^a-zA-Z0-9]/.test(pw)) return { ok: false, reason: 'Add a special character.' }
  return { ok: true }
}

export function randomToken(bytes = 32): string {
  const buf = new Uint8Array(bytes); crypto.getRandomValues(buf); return bytesToHex(buf)
}

function bytesToHex(b: Uint8Array): string { return [...b].map(x => x.toString(16).padStart(2, '0')).join('') }
function hexToBytes(h: string): Uint8Array { const o = new Uint8Array(h.length/2); for (let i=0;i<o.length;i++) o[i]=parseInt(h.slice(i*2,i*2+2),16); return o }
function timingSafeEqual(a: string, b: string): boolean { if (a.length!==b.length) return false; let r=0; for (let i=0;i<a.length;i++) r |= a.charCodeAt(i) ^ b.charCodeAt(i); return r === 0 }
