const TOKEN_CHARS = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";

function bytesToHex(bytes: Uint8Array): string {
  return Array.from(bytes)
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

function hexToBytes(hex: string): Uint8Array<ArrayBuffer> {
  const buffer = new ArrayBuffer(hex.length / 2);
  const bytes = new Uint8Array(buffer);
  for (let i = 0; i < hex.length; i += 2) {
    bytes[i / 2] = parseInt(hex.slice(i, i + 2), 16);
  }
  return bytes;
}

export function randomSaltHex(byteLength = 16): string {
  const buffer = new ArrayBuffer(byteLength);
  const bytes = new Uint8Array(buffer);
  crypto.getRandomValues(bytes);
  return bytesToHex(bytes);
}

export function randomSessionToken(): string {
  return randomSaltHex(32);
}

export async function hashPassword(
  password: string,
  saltHex: string
): Promise<string> {
  const encoder = new TextEncoder();
  const keyMaterial = await crypto.subtle.importKey(
    "raw",
    encoder.encode(password),
    "PBKDF2",
    false,
    ["deriveBits"]
  );
  const derivedBits = await crypto.subtle.deriveBits(
    {
      name: "PBKDF2",
      salt: hexToBytes(saltHex),
      iterations: 100000,
      hash: "SHA-256",
    },
    keyMaterial,
    256
  );
  return bytesToHex(new Uint8Array(derivedBits));
}

export async function verifyPassword(
  password: string,
  saltHex: string,
  expectedHash: string
): Promise<boolean> {
  const actual = await hashPassword(password, saltHex);
  if (actual.length !== expectedHash.length) return false;
  let diff = 0;
  for (let i = 0; i < actual.length; i++) {
    diff |= actual.charCodeAt(i) ^ expectedHash.charCodeAt(i);
  }
  return diff === 0;
}

export function generateRandomCode(
  prefix: string,
  segments: number[] = [4, 4]
): string {
  const makePart = (len: number) => {
    const arr = new Uint8Array(len);
    crypto.getRandomValues(arr);
    let out = "";
    for (let i = 0; i < len; i++) {
      out += TOKEN_CHARS[arr[i] % TOKEN_CHARS.length];
    }
    return out;
  };
  const body = segments.map((s) => makePart(s)).join("-");
  return prefix ? `${prefix}-${body}` : body;
}

export function generateTempPassword(): string {
  return `Tmp-${generateRandomCode("", [4, 4])}!`;
}
