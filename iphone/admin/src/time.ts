const relative = new Intl.RelativeTimeFormat('ar', { numeric: 'auto' });
const digits = new Intl.NumberFormat('ar-SA');

/** «منذ ٣ ساعات» style age of an ISO timestamp. */
export function since(value: string | null | undefined, now = Date.now()) {
  if (!value) return '—';
  const minutes = Math.max(0, Math.round((now - Date.parse(value)) / 60_000));
  if (minutes < 1) return 'الآن';
  if (minutes < 60) return relative.format(-minutes, 'minute');
  const hours = Math.round(minutes / 60);
  if (hours < 48) return relative.format(-hours, 'hour');
  return relative.format(-Math.round(hours / 24), 'day');
}

/** Response-time targets: 4 hours for urgent safety reports, 24 hours otherwise. */
export function overdue(createdAt: string, urgent = false, now = Date.now()) {
  return now - Date.parse(createdAt) > (urgent ? 4 : 24) * 3600_000;
}

export const number = (value: number) => digits.format(value);
