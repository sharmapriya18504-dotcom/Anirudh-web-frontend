const TRUSTED_ORIGINS = [
  'http://localhost:3023',
  'http://127.0.0.1:3023',
  'http://localhost:3000',
  'http://127.0.0.1:3000',
  'https://anirudhkumar.in',
  'https://www.anirudhkumar.in',
];

function allowedOrigins() {
  const extra = String(process.env.TRUSTED_ORIGINS || '')
    .split(',')
    .map((item) => item.trim())
    .filter(Boolean);
  return new Set([...TRUSTED_ORIGINS, ...extra]);
}

export function requestOrigin(header) {
  const origin = header('origin');
  if (origin) return origin;
  const referer = header('referer');
  if (!referer) return '';
  try {
    return new URL(referer).origin;
  } catch {
    return '';
  }
}

export function assertTrustedOrigin(request) {
  const origin = requestOrigin((name) => request.headers.get(name));
  if (!allowedOrigins().has(origin)) {
    const error = new Error('This request origin is not allowed.');
    error.status = 403;
    throw error;
  }
}

export function assertExpressOrigin(req) {
  const origin = requestOrigin((name) => req.get(name));
  if (!allowedOrigins().has(origin)) {
    const error = new Error('This request origin is not allowed.');
    error.status = 403;
    throw error;
  }
}
