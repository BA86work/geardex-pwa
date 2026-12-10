export interface SignOffProof {
  ipAddress: string;
  deviceInfo: string;
  signedAt: string;
  verificationHash: string;
}

export function detectDeviceLabel(): string {
  if (typeof navigator === 'undefined') return 'Unknown Device';
  const ua = navigator.userAgent;

  const os = /iPhone|iPad|iPod/i.test(ua)
    ? 'iOS'
    : /Android/i.test(ua)
    ? 'Android'
    : /Mac OS X/i.test(ua)
    ? 'macOS'
    : /Windows/i.test(ua)
    ? 'Windows'
    : 'Linux';

  const browser = /Edg\//i.test(ua)
    ? 'Edge'
    : /Chrome\//i.test(ua) && !/Edg\//i.test(ua)
    ? 'Chrome'
    : /Safari\//i.test(ua) && !/Chrome\//i.test(ua)
    ? 'Safari'
    : /Firefox\//i.test(ua)
    ? 'Firefox'
    : 'Browser';

  return `${os} • ${browser}`;
}

export async function fetchPublicIpAddress(timeoutMs = 3000): Promise<string> {
  if (typeof navigator !== 'undefined' && !navigator.onLine) {
    return 'Offline (Local Device)';
  }
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch('https://api.ipify.org?format=json', {
      signal: controller.signal,
    });
    if (!res.ok) return 'Unavailable';
    const data = (await res.json()) as { ip?: string };
    return data.ip || 'Unavailable';
  } catch {
    return 'Local / Network Restricted';
  } finally {
    clearTimeout(timer);
  }
}

export async function computeVerificationHash(payload: string): Promise<string> {
  if (typeof crypto !== 'undefined' && crypto.subtle) {
    try {
      const encoded = new TextEncoder().encode(payload);
      const digest = await crypto.subtle.digest('SHA-256', encoded);
      const hex = Array.from(new Uint8Array(digest))
        .map((b) => b.toString(16).padStart(2, '0'))
        .join('');
      return hex.slice(0, 16).toUpperCase();
    } catch {
      // fall through
    }
  }
  // Fallback deterministic short hash
  let hash = 0;
  for (let i = 0; i < payload.length; i += 1) {
    hash = (hash << 5) - hash + payload.charCodeAt(i);
    hash |= 0;
  }
  return Math.abs(hash).toString(16).padStart(8, '0').toUpperCase();
}

export function serializeEntriesDigest(
  entries: Record<
    string,
    { status: string; foundQty: number; damagedQty: number }
  >
): string {
  return Object.keys(entries)
    .sort()
    .map((id) => {
      const e = entries[id];
      return `${id}:${e.status}:${e.foundQty}:${e.damagedQty}`;
    })
    .join(';');
}

export async function createSignOffProof(params: {
  sessionId: string;
  userId: string;
  checkedCount: number;
  entriesDigest?: string;
}): Promise<SignOffProof> {
  const signedAt = new Date().toISOString();
  const deviceInfo = detectDeviceLabel();
  const ipAddress = await fetchPublicIpAddress();
  const raw = `${params.sessionId}|${params.userId}|${ipAddress}|${signedAt}|${params.checkedCount}|${params.entriesDigest ?? ''}`;
  const verificationHash = await computeVerificationHash(raw);

  return {
    ipAddress,
    deviceInfo,
    signedAt,
    verificationHash,
  };
}
