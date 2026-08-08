/** 缺协议时补 https://；已有协议则原样 */
export function normalizeHref(raw: string): string {
  const trimmed = raw.trim();
  if (!trimmed) return '';
  if (/^[a-zA-Z][a-zA-Z0-9+.-]*:/.test(trimmed)) return trimmed;
  return `https://${trimmed}`;
}

/** 仅允许 http / https，拦截 javascript: / data: 等 */
export function isSafeHref(href: string): boolean {
  try {
    const url = new URL(href);
    return url.protocol === 'http:' || url.protocol === 'https:';
  } catch {
    return false;
  }
}

/** 规范化后校验；失败返回 null */
export function toSafeHref(raw: string): string | null {
  const href = normalizeHref(raw);
  return isSafeHref(href) ? href : null;
}

/** 展示用主机名；非法则返回空串 */
export function hrefHostname(href: string): string {
  try {
    return new URL(href).hostname;
  } catch {
    return '';
  }
}
