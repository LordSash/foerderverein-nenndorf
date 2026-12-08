// Basispfad der Website: "" bei eigener Domain, "/foerderverein-nenndorf" unter github.io.
const base = import.meta.env.BASE_URL.replace(/\/$/, '');

/** Interne Pfade ("/events/") mit dem Basispfad versehen. */
export const url = (path: string) => (path.startsWith('/') && !path.startsWith('//') ? base + path : path);

/** Aktueller Pfad ohne Basispfad, z. B. für die Markierung im Menü. */
export const stripBase = (pathname: string) => (base && pathname.startsWith(base) ? pathname.slice(base.length) || '/' : pathname);
