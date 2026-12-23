// SEC-003: constant-time comparison for secrets in the send-reminders Edge Function.
// Hashes both inputs with SHA-256 via Web Crypto (available in Deno) and compares
// the fixed-length digests byte by byte with an accumulated XOR. Never compares
// the raw secret strings with `===`.

export async function constantTimeEqual(a: string, b: string): Promise<boolean> {
  const encoder = new TextEncoder();
  const [digestA, digestB] = await Promise.all([
    crypto.subtle.digest("SHA-256", encoder.encode(a)),
    crypto.subtle.digest("SHA-256", encoder.encode(b)),
  ]);

  const bytesA = new Uint8Array(digestA);
  const bytesB = new Uint8Array(digestB);

  let diff = 0;
  for (let i = 0; i < bytesA.length; i++) {
    diff |= bytesA[i] ^ bytesB[i];
  }
  return diff === 0;
}
