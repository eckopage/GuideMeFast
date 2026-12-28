const trimSlash = (path: string): string => path.replace(/\/+$/, '');

/**
 * Is the browser already on `url`? The query string and the hash only count
 * when `url` has them, so `/reports` also matches `/reports?page=2`.
 */
export function isCurrentUrl(url: string, current: string = window.location.href): boolean {
    const here = new URL(current);
    const there = new URL(url, current);
    return (
        here.origin === there.origin &&
        trimSlash(here.pathname) === trimSlash(there.pathname) &&
        (!there.search || here.search === there.search) &&
        (!there.hash || here.hash === there.hash)
    );
}

/** Would opening `url` only change the hash, i.e. keep this page (and the tour) alive? */
export function isHashChange(url: string, current: string = window.location.href): boolean {
    const there = new URL(url, current);
    return !!there.hash && there.href.split('#')[0] === current.split('#')[0];
}
