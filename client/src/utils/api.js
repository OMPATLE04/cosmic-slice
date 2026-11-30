const TOKEN_KEY = "cosmic_slice_jwt_v1";

export function loadToken() {
  try {
    return window.localStorage.getItem(TOKEN_KEY) || "";
  } catch (_) {
    return "";
  }
}

export function saveToken(tok) {
  try {
    if (tok) window.localStorage.setItem(TOKEN_KEY, tok);
    else window.localStorage.removeItem(TOKEN_KEY);
  } catch (_) {}
}

export async function apiRequest(path, options = {}, token = loadToken()) {
  const headers = {
    "Content-Type": "application/json",
    ...(options.headers || {})
  };
  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }
  const res = await fetch(path, { ...options, headers, cache: "no-store" });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const err = new Error(data.error || `Request failed (${res.status})`);
    err.status = res.status;
    throw err;
  }
  return data;
}

export async function adminApiRequest(path, adminPin, options = {}) {
  const res = await fetch(path, {
    ...options,
    headers: {
      "Content-Type": "application/json",
      "x-admin-pin": adminPin,
      ...(options.headers || {})
    },
    cache: "no-store"
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data.error || `Request failed (${res.status})`);
  }
  return data;
}
