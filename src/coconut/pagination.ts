// Only page numbers cross the API boundary. Never treat returned URLs as fetch targets.
export function navigation(headers: Headers, url: URL) {
  const pages: { nextPage: number | null; previousPage: number | null } = {
    nextPage: null,
    previousPage: null,
  };
  for (const match of (headers.get('link') ?? '').matchAll(/<([^>]+)>\s*;\s*rel="?([a-z]+)"?/gi)) {
    const [, target, rel] = match;
    if (!target || (rel !== 'next' && rel !== 'prev' && rel !== 'previous')) continue;
    if (!URL.canParse(target, url.href)) continue;
    const link = new URL(target, url);
    if (
      link.origin !== url.origin ||
      link.pathname !== url.pathname ||
      link.username ||
      link.password
    )
      continue;
    const page = Number(link.searchParams.get('page'));
    if (Number.isSafeInteger(page) && page > 0)
      pages[rel === 'next' ? 'nextPage' : 'previousPage'] = page;
  }
  return pages;
}
