/**
 * Two counters and nothing else: a page visit, and a plan created.
 * No cookies, no storage, no course data. Off unless VITE_COUNT_URL is set at build time.
 */
export type CountEvent = 'visit' | 'plan-created';
const endpoint: string = import.meta.env.VITE_COUNT_URL ?? '';
export const counting = endpoint !== '';
const sent = new Set<CountEvent>();

export function count(event: CountEvent): void {
  if (!endpoint || sent.has(event) || navigator.webdriver && !endpoint.includes('localhost')) return;
  sent.add(event);
  const url = new URL(endpoint);
  // GoatCounter's documented pixel parameters: p = path or event name, e = is an event.
  url.searchParams.set('p', event === 'visit' ? '/' : event);
  if (event !== 'visit') url.searchParams.set('e', 'true');
  url.searchParams.set('rnd', Math.random().toString(36).slice(2, 8));
  void fetch(url, { mode: 'no-cors', credentials: 'omit', referrerPolicy: 'no-referrer', keepalive: true }).catch(() => undefined);
}
