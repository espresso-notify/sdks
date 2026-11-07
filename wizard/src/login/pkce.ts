import { createHash } from 'node:crypto';

const base64url = (bytes: Uint8Array): string => Buffer.from(bytes).toString('base64url');

/** The verifier of one login: 32 random bytes as 43 base64url characters. It never leaves the machine until the exchange. */
export function newVerifier(randomBytes: (size: number) => Uint8Array): string {
  return base64url(randomBytes(32));
}

/** `base64url(sha256(verifier))`, PKCE S256 (RFC 7636). */
export function challengeOf(verifier: string): string {
  return base64url(createHash('sha256').update(verifier, 'ascii').digest());
}

export type OsFamily = 'darwin' | 'linux' | 'win32' | 'other';

export function osFamily(platform: string): OsFamily {
  return platform === 'darwin' || platform === 'linux' || platform === 'win32' ? platform : 'other';
}
