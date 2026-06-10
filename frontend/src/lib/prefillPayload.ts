/**
 * URL-safe base64 encode/decode cho payload prefill truyền giữa các tab.
 *
 * Dùng cho luồng: trang /inventory/discovery → mở tab mới sang form Application/Database
 * với data scan sẵn. Vì `location.state` của React Router không xuyên được sang tab mới
 * (window.open tạo SPA instance mới), payload đi qua query string `?prefill=<base64>`.
 *
 * UTF-8 safe — description tiếng Việt etc. encode/decode được sạch.
 * URL-safe alphabet (no `+`, `/`, `=`) tránh đụng URL parser quirks.
 */

export function encodePrefill(data: unknown): string {
  const json = JSON.stringify(data);
  const bytes = new TextEncoder().encode(json);
  let bin = "";
  for (const b of bytes) bin += String.fromCharCode(b);
  return btoa(bin)
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/, "");
}

export function decodePrefill<T>(s: string | null | undefined): T | null {
  if (!s) return null;
  try {
    const b64 = s.replace(/-/g, "+").replace(/_/g, "/");
    const bin = atob(b64);
    const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    const json = new TextDecoder().decode(bytes);
    return JSON.parse(json) as T;
  } catch {
    return null;
  }
}
