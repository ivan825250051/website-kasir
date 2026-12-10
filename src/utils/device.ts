/**
 * Detects whether the incoming HTTP request or browser User-Agent originates from a mobile phone (HP).
 * Desktop PCs, laptops (including Windows touchscreen laptops), and desktop browsers return false.
 */
export function isMobilePhoneFromHeaders(
  userAgent: string | null | undefined,
  secChUaMobile?: string | null | undefined
): boolean {
  if (secChUaMobile && secChUaMobile.trim() === '?1') {
    return true;
  }

  const ua = userAgent ?? '';
  if (!ua) return false;

  if (
    /Android.+Mobile|iPhone|iPod|Windows Phone|IEMobile|BlackBerry|BB10|Opera Mini|Opera Mobi|webOS|Mobile Safari/i.test(
      ua
    )
  ) {
    return true;
  }

  if (
    /Android/i.test(ua) &&
    !/Windows NT|Macintosh|X11;\s*Linux x86_64/i.test(ua)
  ) {
    return true;
  }

  return false;
}
