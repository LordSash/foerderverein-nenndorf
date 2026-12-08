// Termine werden als lokale "Wanduhrzeit" gespeichert (2023-12-16T12:00) und
// immer in UTC formatiert – so verschiebt sich nichts, egal wo gebaut wird.
const tz = 'UTC';
const asDate = (s: string | Date) => (s instanceof Date ? s : new Date(s.length === 10 ? s + 'T00:00Z' : s + 'Z'));

const fmt = (opts: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat('de-DE', { timeZone: tz, ...opts });

export const longDate = (d: string | Date) => fmt({ day: 'numeric', month: 'long', year: 'numeric' }).format(asDate(d));
export const weekdayDate = (d: string | Date) =>
  fmt({ weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }).format(asDate(d));
export const shortDate = (d: string | Date) => fmt({ day: '2-digit', month: '2-digit' }).format(asDate(d));
export const day = (d: string | Date) => fmt({ day: 'numeric' }).format(asDate(d));
export const monthShort = (d: string | Date) => fmt({ month: 'short' }).format(asDate(d)).replace('.', '');
export const year = (d: string | Date) => asDate(d).getUTCFullYear();
export const time = (d: string) => (d.length > 10 ? d.slice(11, 16) : '');

/** "16.–17. Dezember 2023" bzw. "22. März 2024, 19:00–21:00 Uhr" */
export function eventRange(start: string, end?: string, allDay = false): string {
  const sameDay = !end || end.slice(0, 10) === start.slice(0, 10);
  let out: string;
  if (sameDay) out = weekdayDate(start);
  else {
    const s = asDate(start), e = asDate(end!);
    const sameMonth = s.getUTCMonth() === e.getUTCMonth() && s.getUTCFullYear() === e.getUTCFullYear();
    out = sameMonth
      ? `${s.getUTCDate()}.–${longDate(end!)}`
      : `${fmt({ day: 'numeric', month: 'long' }).format(s)} – ${longDate(end!)}`;
  }
  if (!allDay && time(start) && time(start) !== '00:00') {
    out += `, ${time(start)}${end && sameDay && time(end) ? `–${time(end)}` : ''} Uhr`;
  }
  return out;
}

export const isoDate = (d: string | Date) => asDate(d).toISOString();

/** Kurzes Datum für Listen: "Sa., 12.12." bzw. mit Jahr "09.09.2026" */
export const rowDate = (d: string | Date) =>
  fmt({ weekday: 'short', day: '2-digit', month: '2-digit' }).format(asDate(d));
export const numericDate = (d: string | Date) =>
  fmt({ day: '2-digit', month: '2-digit', year: 'numeric' }).format(asDate(d));
