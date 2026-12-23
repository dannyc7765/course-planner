// @ts-nocheck -- the data scripts are plain JavaScript
import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { politeClient, robotsAllow, USER_AGENT } from '../scripts/lib/polite.mjs';
import { fetchCatalog, readCatalogPage } from '../scripts/lib/catalog.mjs';
import { fetchAtlas, readTerms, termsToSearch } from '../scripts/lib/atlas.mjs';
import { applyAtlas, applyCatalog } from '../scripts/lib/assemble.mjs';
import { compareData } from '../scripts/lib/gate.mjs';

const data = JSON.parse(readFileSync('src/data/courses.json', 'utf8'));
const copy = () => structuredClone(data);
const at = (d, code) => d.courses.find((c) => c.code === code);
const reply = (body, status = 200, headers = {}) => new Response(typeof body === 'string' ? body : JSON.stringify(body), { status, headers });
const page = (code, title = 'T', extra = '') => {
  const [s, n] = code.split(' ');
  return Object.entries({ 'Subject Code': s, 'Course Number': n, 'Course Title': title, 'Credit Hours Max': '3', 'Course Typically Offered': 'FSS', Prerequisites: '000461', 'Add Consent': 'No Special Consent Required' })
    .map(([k, v]) => `<h3 class="field-label">${k}</h3><div class="field-value">${v}</div>`).join('') + extra;
};

describe('requests to Emory', () => {
  it('go one at a time, spaced out, with an honest name', async () => {
    let active = 0, most = 0; const times = [], agents = new Set();
    const client = politeClient({ delay: 40, fetch: async (_u, o) => {
      times.push(performance.now()); agents.add(o.headers['User-Agent']); most = Math.max(most, ++active);
      await new Promise((r) => setTimeout(r, 10)); active--; return reply('ok');
    } });
    await Promise.all(['a', 'b', 'c'].map((p) => client.text(`https://x.test/${p}`)));
    expect(most).toBe(1);
    expect(times[1] - times[0]).toBeGreaterThanOrEqual(38);
    expect([...agents]).toEqual([USER_AGENT]);
    expect(USER_AGENT).toBe('Switchboard-course-planner/1.0 (+https://github.com/dannyc7765/course-planner)');
  });
  for (const [name, answer] of [
    ['a server error', () => reply('no', 500)], ['a rate limit', () => reply('slow down', 429)], ['a bot check', () => reply('x', 202, { 'x-amzn-waf-action': 'challenge' })],
    ['an empty page', () => reply('')], ['a dropped connection', () => { throw new Error('reset'); }],
  ]) it(`stop for good after ${name}, with no retry`, async () => {
    let sent = 0;
    const client = politeClient({ delay: 0, fetch: async () => { sent++; return answer(); } });
    await expect(client.text('https://x.test/1')).rejects.toThrow(/Stopped/);
    await expect(client.text('https://x.test/2')).rejects.toThrow(/Stopped/);
    expect(sent).toBe(1);
  });
  it('respect robots.txt', async () => {
    const ask = (txt) => robotsAllow(politeClient({ delay: 0, fetch: async () => reply(txt) }), 'https://x.test');
    await expect(ask('User-agent: *\nAllow: /')).resolves.toBeUndefined();
    await expect(ask('User-agent: *\nDisallow: /')).rejects.toThrow(/does not allow/);
  });
  it('never exceed the request limit', async () => {
    const client = politeClient({ delay: 0, limit: 1, fetch: async () => reply('ok') });
    await client.text('https://x.test/1');
    await expect(client.text('https://x.test/2')).rejects.toThrow(/limit/);
  });
});

describe('finding terms', () => {
  const menu = (list) => list.map(([code, name, status]) => `{"code":"${code}","name":"${name}","short":"x","contains":"","status":"${status}"}`).join();
  const html = menu([['5276', 'Summer 2027', 'clss-publish'], ['5271', 'Spring 2027', 'clss-publish'], ['5266', 'Summer 2026', 'historical'], ['5246', 'Summer 2024', 'historical'], ['5200', 'Test Term', 'x']]);
  it('reads Spring, Summer and Fall from the Atlas menu, newest first', () => {
    expect(readTerms(html).map((t) => t.name)).toEqual(['Summer 2027', 'Spring 2027', 'Summer 2026', 'Summer 2024']);
    expect(() => readTerms('<html>')).toThrow(/No terms/);
  });
  it('searches open terms and missing recent ones, not old or stored history', () => {
    const stored = [{ code: '5271', name: 'Spring 2027' }, { code: '5249', name: 'Fall 2024' }];
    expect(termsToSearch(readTerms(html), stored).map((t) => t.name)).toEqual(['Summer 2027', 'Spring 2027', 'Summer 2026']);
  });
  it('adds a new summer to the data without a code change', async () => {
    const client = politeClient({ delay: 0, fetch: async (url, o) => {
      if (!url.includes('/api/')) return reply(html);
      const body = JSON.parse(o.body);
      if (url.includes('route=search')) return reply({ results: body.other.srcdb === '5276' ? [{ code: 'CS 170', crn: '1', srcdb: '5276' }, { code: 'CS 999', crn: '2' }] : [] });
      return reply({ code: 'CS 170', title: 'Introduction To Computer Science I', hours_html: '4', registration_restrictions: '', consent_required: '', clssnotes: '' });
    } });
    const atlas = await fetchAtlas(client, { CS: '.*' }, data.terms);
    const catalog = Object.fromEntries(data.courses.filter((c) => c.catalog).map((c) => [c.code, c.catalog]));
    const next = applyAtlas(data, atlas, catalog, '2027-03-01');
    expect(next.terms[0]).toEqual({ code: '5276', name: 'Summer 2027', open: true });
    expect(at(next, 'CS 170').terms[0]).toBe('Summer 2027');
    expect(at(next, 'CS 170').terms).toContain('Fall 2026');
    expect(at(next, 'CS 253').terms).not.toContain('Spring 2027'); // no longer listed in a term that was searched
    expect(at(next, 'CS 253').rule).toEqual(at(data, 'CS 253').rule);
  });
});

describe('catalog pages', () => {
  it('are read field by field', () => {
    expect(readCatalogPage(page('CS 253', 'Data &amp; Things'), '1')).toMatchObject({ code: 'CS 253', entry: { title: 'Data & Things', credits: 3, ruleId: '000461', consent: false, offered: ['Fall', 'Spring', 'Summer'] } });
  });
  it('stop the run if the layout or the course behind an address changes', async () => {
    expect(() => readCatalogPage('<html>new design</html>', '1')).toThrow(/expected fields/);
    const client = politeClient({ delay: 0, fetch: async (u) => reply(u.endsWith('robots.txt') ? 'Allow: /' : page('CS 999')) });
    await expect(fetchCatalog(client, { 'CS 253': '1' })).rejects.toThrow(/is now CS 999/);
  });
});

describe('publish or hold', () => {
  const change = (n, f) => { const d = copy(); d.courses.filter((c) => c.catalog).slice(0, n).forEach(f); return compareData(data, d); };
  it('publishes when nothing changed, and ignores the date', () => {
    const d = copy(); d.courses.forEach((c) => { c.checked = '2030-01-01'; });
    expect(compareData(data, d)).toMatchObject({ decision: 'publish', changed: [], rules: [] });
  });
  it('allows exactly 5% and holds above it', () => {
    expect(data.courses).toHaveLength(90); // 5% of 90 is 4.5
    expect(change(4, (c) => { c.title += '!'; }).decision).toBe('publish');
    expect(change(5, (c) => { c.title += '!'; })).toMatchObject({ decision: 'hold', rules: [] });
  });
  it('holds for any single prerequisite change', () => {
    for (const edit of [
      (c) => { c.rule = { course: 'CS 170' }; }, (c) => { c.catalog.ruleId = '999999'; }, (c) => { c.check = 'Unclear.'; c.rule = null; }, (c) => { c.catalog.consent = true; },
    ]) {
      const d = copy(); edit(at(d, 'CS 253'));
      const r = compareData(data, d);
      expect(r).toMatchObject({ decision: 'hold', rules: ['CS 253'] });
      expect(r.details).toContain('CS 253');
    }
  });
  it('holds when a course appears or disappears', () => {
    const gone = copy(); gone.courses.pop();
    expect(compareData(data, gone).decision).toBe('hold');
    expect(compareData(gone, data).decision).toBe('hold');
  });
  it('gives the same change the same ID, and a different change a different one', () => {
    const title = (t) => { const d = copy(); at(d, 'CS 253').title = t; return compareData(data, d).fingerprint; };
    expect(title('A')).toBe(title('A'));
    expect(title('A')).not.toBe(title('B'));
  });
  it('a nightly catalog update never touches rules or terms read from Atlas', () => {
    const catalog = { 'CS 253': { ...at(data, 'CS 253').catalog, title: 'Renamed', credits: 4 } };
    const after = at(applyCatalog(data, catalog), 'CS 253'), before = at(data, 'CS 253');
    expect(after).toMatchObject({ title: 'Renamed', credits: [4, 4], rule: before.rule, terms: before.terms });
  });
});
