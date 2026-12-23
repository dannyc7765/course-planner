// Every request to Emory goes through here: one at a time, slowly, honestly labelled, and stopping at the first sign of trouble.
export const USER_AGENT = 'Switchboard-course-planner/1.0 (+https://github.com/dannyc7765/course-planner)';
export const DELAY_MS = 2000;

export class Stopped extends Error {}

/** Both sites answered automated requests with a browser check. Each stays off until Emory approves and its variable is set to "permitted". */
const NEEDS_APPROVAL = { 'college.catalog.emory.edu': 'CATALOG_ACCESS', 'atlas.emory.edu': 'ATLAS_ACCESS' };

export function politeClient({ fetch: fake, delay = DELAY_MS, limit = 400 } = {}) {
  const send = fake ?? globalThis.fetch;
  let queue = Promise.resolve(), stopped = null, count = 0;
  async function one(url, { missingOk = false, ...options } = {}) {
    if (stopped) throw stopped;
    const stop = (why) => { stopped = new Stopped(`Stopped after ${count} requests. ${new URL(url).host} ${why}`); throw stopped; };
    const approval = NEEDS_APPROVAL[new URL(url).hostname];
    if (!fake && approval && process.env[approval] !== 'permitted') stop(`is off until Emory approves automated reading (${approval}). Nothing was sent.`);
    if (count >= limit) stop(`would exceed the limit of ${limit} requests.`);
    if (count > 0) await new Promise((r) => setTimeout(r, delay));
    count++;
    let res, body;
    try {
      res = await send(url, { ...options, redirect: 'follow', headers: { ...options?.headers, 'User-Agent': USER_AGENT }, signal: AbortSignal.timeout(30_000) });
      body = await res.text();
    } catch (error) { stop(`did not answer (${error.message}).`); }
    // Never retried and never worked around: a bot check is the site saying no.
    if (res.headers.get('x-amzn-waf-action')) stop('asked for a browser check, so automated requests are not welcome.');
    if (res.status === 404 && missingOk) return null;
    if (res.status !== 200) stop(`answered ${res.status} for ${new URL(url).pathname}.`);
    if (!body) stop('sent an empty page.');
    return body;
  }
  return {
    get count() { return count; },
    /**
     * Calls made at the same moment still go out one after another.
     * With `missingOk`, a plain 404 returns null instead of stopping. It is used only for the first full read, because the sitemap is out of date.
     */
    text(url, options) { const job = queue.then(() => one(url, options)); queue = job.catch(() => undefined); return job; },
  };
}

export async function robotsAllow(client, origin) {
  const text = await client.text(`${origin}/robots.txt`);
  // Only plain "keep out" rules matter here. Anything that blocks everything, or /courses, means stop.
  if (/^\s*disallow:\s*(\/|\/courses\S*)\s*$/im.test(text)) throw new Stopped(`${origin}/robots.txt does not allow this.`);
}
