/**
 * Two counters and nothing else: a page visit, and a plan created.
 * No cookies, no storage, no course data. Off unless VITE_COUNT_URL is set at build time.
 */
export type CountEvent = 'visit' | 'plan-created';
const endpoint: string = import.meta.env.VITE_COUNT_URL ?? '';
export const counting = endpoint !== '';
/**
 * Opening the site once with ?count=off keeps this browser out of the count for good. ?count=on undoes it.
 * The choice is stored only in this browser, and is taken out of the address so a shared link never carries it.
 */
export const excluded = (() => {
  const url = new URL(location.href), choice = url.searchParams.get('count');
  try {
    if (choice === 'off') localStorage.setItem('count', 'off');
    if (choice === 'on') localStorage.removeItem('count');
    if (choice !== null) { url.searchParams.delete('count'); history.replaceState(null, '', url); }
    return localStorage.getItem('count') === 'off';
  } catch { return choice === 'off'; }
})();
const sent = new Set<CountEvent>();

export function count(event: CountEvent): void {
  if (!endpoint || excluded || sent.has(event) || navigator.webdriver && !endpoint.includes('localhost')) return;
  sent.add(event);
  const url = new URL(endpoint);
  // GoatCounter's documented pixel parameters: p = path or event name, e = is an event.
  url.searchParams.set('p', event === 'visit' ? '/' : event);
  if (event !== 'visit') url.searchParams.set('e', 'true');
  url.searchParams.set('rnd', Math.random().toString(36).slice(2, 8));
  void fetch(url, { mode: 'no-cors', credentials: 'omit', referrerPolicy: 'no-referrer', keepalive: true }).catch(() => undefined);
}
