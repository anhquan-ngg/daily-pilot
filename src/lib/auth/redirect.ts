const FALLBACK = "/";

/**
 * Returns `target` only if it is a same-origin relative path; otherwise the fallback.
 * Blocks open redirects such as "//evil.com", "/\evil.com" and absolute URLs.
 */
export function safeRedirectPath(target: string | null | undefined, fallback = FALLBACK): string {
  if (!target || !target.startsWith("/") || target.startsWith("//") || target.includes("\\")) {
    return fallback;
  }
  if (/[\u0000-\u001f]/.test(target)) {
    return fallback;
  }
  return target;
}
