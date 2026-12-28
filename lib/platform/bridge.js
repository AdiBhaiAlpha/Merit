// Typed access to the native Android shell bridge, when present.
// The WebView exposes a versioned bridge on the trusted local origin only;
// in a normal browser every call here is a safe no-op returning null/false.
export function getNativeBridge() {
  if (typeof window === 'undefined') return null;
  return window.MeritNative || window.DeshbookNative || null;
}

export function isNativeApp() {
  if (typeof window === 'undefined') return false;
  return Boolean(getNativeBridge()) || window.location.hostname === 'appassets.androidplatform.net';
}

export function getAppInfo() {
  const bridge = getNativeBridge();
  try {
    const raw = bridge?.getAppInfo?.();
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

export function openNativeMediaPicker(kind = 'image') {
  const bridge = getNativeBridge();
  try {
    if (bridge?.requestMediaPicker) {
      bridge.requestMediaPicker(JSON.stringify({ kind, multiple: kind === 'image' }));
      return true;
    }
  } catch {}
  return false;
}

export function shareContent(payload) {
  const bridge = getNativeBridge();
  try {
    if (bridge?.shareContent) {
      bridge.shareContent(JSON.stringify(payload || {}));
      return true;
    }
  } catch {}
  return false;
}

export function triggerHaptic(kind = 'light') {
  const bridge = getNativeBridge();
  try { bridge?.triggerHaptic?.(kind); } catch {}
}
