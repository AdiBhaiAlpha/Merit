export const runtime = 'nodejs';

const ALLOWED_ORIGINS = new Set([
  'https://merit.asf.run',
  'https://deshbook.vercel.app',
  'https://appassets.androidplatform.net',
  'http://localhost:3000',
  'http://127.0.0.1:3000',
]);

const ALLOWED_MIME_TYPES = new Set([
  'image/jpeg',
  'image/jpg',
  'image/png',
  'image/webp',
  'image/gif',
  'image/heic',
  'image/heif',
]);

const MAX_BYTES = 32 * 1024 * 1024;

function corsHeaders(request) {
  const origin = request.headers.get('origin') || '';
  const allowOrigin = ALLOWED_ORIGINS.has(origin) ? origin : 'https://merit.asf.run';
  return {
    'Access-Control-Allow-Origin': allowOrigin,
    'Access-Control-Allow-Methods': 'POST, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type, Authorization, X-Merit-Operation',
    'Vary': 'Origin',
  };
}

function logUpload(level, details) {
  // Never log secrets, API keys, passwords, authorization headers, or full URLs with keys.
  const entry = {
    scope: 'api_upload',
    ts: new Date().toISOString(),
    ...details,
  };
  if (level === 'error') console.error(JSON.stringify(entry));
  else console.log(JSON.stringify(entry));
}

function fail(request, status, code, stage, message, requestId, extra = {}) {
  logUpload('error', {
    requestId,
    operation: extra.operation || 'image_upload',
    userId: extra.userId || '',
    httpStatus: status,
    code,
    stage,
    providerStatus: extra.providerStatus || null,
    message,
  });
  return Response.json(
    { error: message, code, stage, requestId },
    { status, headers: corsHeaders(request) },
  );
}

export async function OPTIONS(request) {
  return new Response(null, { status: 204, headers: corsHeaders(request) });
}

// Server-side ImgBB proxy: keeps IMGBB_API_KEY off client bundles and returns
// structured errors + safe CORS headers for both website and native clients.
export async function POST(request) {
  const requestId = `upl-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
  const apiKey = process.env.IMGBB_API_KEY || process.env.NEXT_PUBLIC_IMGBB_API_KEY;
  if (!apiKey) {
    return fail(
      request,
      503,
      'UPLOAD_CONFIG_MISSING',
      'config',
      'Image upload service is temporarily unavailable.',
      requestId,
    );
  }

  let operation = (request.headers.get('x-merit-operation') || 'image_upload').slice(0, 40);
  let userId = '';

  try {
    const incoming = await request.formData();
    const file = incoming.get('image');
    if (typeof incoming.get('operation') === 'string') {
      operation = incoming.get('operation').slice(0, 40) || operation;
    }
    if (typeof incoming.get('userId') === 'string') {
      // Safe internal identifier only (no emails/tokens)
      userId = incoming.get('userId').replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 48);
    }

    if (!file || typeof file === 'string') {
      return fail(request, 400, 'MEDIA_UNAVAILABLE', 'validate', 'No image file was received. Please choose an image and try again.', requestId, { operation, userId });
    }
    const mime = String(file.type || '').toLowerCase();
    if (mime && !ALLOWED_MIME_TYPES.has(mime)) {
      return fail(request, 415, 'INVALID_MEDIA_TYPE', 'validate', 'Only JPG, PNG, WebP, GIF, or HEIC images are supported.', requestId, { operation, userId });
    }
    if (!file.size || file.size <= 0) {
      return fail(request, 400, 'MEDIA_UNAVAILABLE', 'validate', 'The selected image could not be read. Please choose another file.', requestId, { operation, userId });
    }
    if (file.size > MAX_BYTES) {
      return fail(request, 413, 'FILE_TOO_LARGE', 'validate', 'This image is too large. Please choose an image under 32MB.', requestId, { operation, userId });
    }

    const outgoing = new FormData();
    outgoing.append('image', file, file.name || 'image.jpg');

    let upstream;
    let lastFetchErr = null;
    for (let attempt = 0; attempt < 2; attempt += 1) {
      try {
        // eslint-disable-next-line no-await-in-loop
        upstream = await fetch(`https://api.imgbb.com/1/upload?key=${encodeURIComponent(apiKey)}`, {
          method: 'POST',
          body: outgoing,
          signal: AbortSignal.timeout(45000),
        });
        break;
      } catch (fetchErr) {
        lastFetchErr = fetchErr;
      }
    }
    if (!upstream) {
      const isTimeout = lastFetchErr?.name === 'TimeoutError' || lastFetchErr?.name === 'AbortError';
      return fail(
        request,
        504,
        isTimeout ? 'NETWORK_TIMEOUT' : 'IMAGE_UPLOAD_FAILED',
        'provider_fetch',
        isTimeout ? 'Image upload timed out. Please check your connection and try again.' : 'Image upload service is temporarily unavailable.',
        requestId,
        { operation, userId },
      );
    }

    const rawText = await upstream.text().catch(() => '');
    let data = null;
    try { data = rawText ? JSON.parse(rawText) : null; } catch {}

    if (!upstream.ok || !data?.success) {
      const providerMsg = data?.error?.message || `Provider returned HTTP ${upstream.status}`;
      const status = upstream.status === 429 ? 429 : upstream.status === 413 ? 413 : 502;
      const code = upstream.status === 429
        ? 'RATE_LIMITED'
        : upstream.status === 401 || upstream.status === 403
          ? 'UPLOAD_AUTHORIZATION_FAILED'
          : 'IMAGE_UPLOAD_FAILED';
      const userMessage = upstream.status === 429
        ? 'Too many uploads right now. Please wait a moment and try again.'
        : 'Image upload service is temporarily unavailable.';
      return fail(request, status, code, 'provider_response', userMessage, requestId, {
        operation,
        userId,
        providerStatus: upstream.status,
        providerMessage: String(providerMsg).slice(0, 120),
      });
    }

    const url = data?.data?.url;
    if (typeof url !== 'string' || !/^https:\/\//i.test(url)) {
      return fail(request, 502, 'INVALID_UPLOAD_RESPONSE', 'provider_response', 'Image upload returned an invalid URL. Please try again.', requestId, { operation, userId });
    }

    logUpload('info', { requestId, operation, userId, httpStatus: 200, stage: 'complete', size: file.size });
    return Response.json(
      {
        url,
        displayUrl: data.data.display_url || url,
        thumbUrl: data.data.thumb?.url || url,
        deleteUrl: data.data.delete_url || '',
        requestId,
      },
      { status: 200, headers: corsHeaders(request) },
    );
  } catch (err) {
    return fail(
      request,
      500,
      'UNKNOWN_ERROR',
      'server',
      err?.message === 'Failed to parse body as FormData.'
        ? 'The selected image could not be read. Please try another file.'
        : 'Image upload failed unexpectedly. Please try again.',
      requestId,
      { operation, userId },
    );
  }
}
