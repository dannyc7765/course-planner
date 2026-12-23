import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';

const MID = '/#done=CS-170.CS-171.MATH-111.CS-253&to=CS-452';
const lamp = (page: Page, code: string) => page.getByRole('checkbox', { name: `${code} completed`, exact: true });
const node = (page: Page, code: string) => page.getByRole('button', { name: new RegExp(`^${code},`) });
const next = (page: Page) => page.locator('#next > div').first();

test.beforeEach(async ({ page }) => {
  await page.clock.setFixedTime(new Date('2027-01-05T12:00:00'));
  await page.route('http://localhost:4999/**', (route) => route.fulfill({ status: 200, body: '' }));
});

test('completing a course lights up what it unlocks', async ({ page }) => {
  await page.goto('/');
  await expect(node(page, 'CS 171')).toHaveAccessibleName(/locked/);
  await lamp(page, 'CS 170').click();
  await expect(node(page, 'CS 171')).toHaveAccessibleName(/can take next/);
  await expect(page.getByText(/CS 170 completed\. Unlocks .*CS 171/)).toBeAttached();
  await expect(next(page)).toContainText('CS 171');
  await expect(page).toHaveURL(/done=CS-170/);
  await lamp(page, 'CS 170').click();
  await expect(node(page, 'CS 171')).toHaveAccessibleName(/locked/);
});

test('search finds a course by number or title', async ({ page }) => {
  await page.goto('/');
  const search = page.getByRole('searchbox', { name: 'Search courses' });
  await search.fill('cs253');
  await expect(page.locator('.picker-list label')).toHaveCount(2); // Atlanta and Oxford
  await search.fill('operating');
  await page.locator('.picker-list').getByRole('checkbox', { name: /CS 452/ }).check();
  await expect(page).toHaveURL(/done=CS-452/);
  await search.fill('zzz');
  await expect(page.getByText('No course matches')).toBeVisible();
});

test('locked courses say exactly what is missing', async ({ page }) => {
  await page.goto(MID);
  await expect(page.locator('#next li').filter({ has: page.getByText('CS 350', { exact: true }) })).toContainText('Missing: CS 255');
  await node(page, 'CS 350').click();
  await expect(page.getByRole('region', { name: 'CS 350 details' })).toContainText('Missing: CS 255');
});

test('an Oxford course is not assumed to count where the rule does not name it', async ({ page }) => {
  await page.goto('/#done=CS_OX-253');
  await expect(next(page)).toContainText('CS 315');
  await expect(next(page)).not.toContainText('CS 377');
  await expect(node(page, 'CS 377')).toHaveAccessibleName(/check with your advisor/);
});

test('shows the shortest path to a target', async ({ page }) => {
  await page.goto('/');
  await page.getByLabel('Target course').selectOption('CS 350');
  await expect(page.locator('.steps > li')).toHaveCount(4);
  await expect(page.locator('#path')).toContainText('5 courses over at least 4 semesters');
});

for (const [degree, total] of [['BA', 14], ['BS', 18]] as const) {
  test(`drafts a ${degree} plan and warns when a move breaks it`, async ({ page }) => {
    await page.goto('/#done=CS-170.MATH-111');
    await page.getByText(`CS ${degree}`, { exact: true }).click();
    await page.getByRole('button', { name: 'Draft my plan' }).click();
    await expect(page.locator('.verdict')).toContainText('Every prerequisite is met in order.');
    await expect(page.locator('.verdict')).toContainText(`All ${total} course requirements`);
    await page.getByLabel('Move CS 253', { exact: true }).selectOption({ index: 0 });
    await expect(page.locator('.verdict')).toContainText('1 prerequisite problem');
    await expect(page.locator('[data-course="CS 253"]')).toContainText('CS 171 can’t be in the same semester.');
  });
}

test('a course can be dragged to another semester', async ({ page, isMobile }) => {
  test.skip(isMobile, 'Phones use the Move menu.');
  await page.goto('/#done=CS-170.MATH-111');
  await page.getByRole('button', { name: 'Draft my plan' }).click();
  await page.locator('.terms').evaluate((el) => el.scrollIntoView({ behavior: 'instant', block: 'start' }));
  const from = (await page.locator('[data-course="CS 253"] > b').boundingBox())!;
  const to = (await page.locator('.terms > li').first().boundingBox())!;
  // Move in steps, as a hand does. One big jump never starts a browser drag.
  await page.mouse.move(from.x + 10, from.y + 8);
  await page.mouse.down();
  await page.mouse.move(from.x - 10, from.y + 12, { steps: 4 });
  await page.mouse.move(to.x + 80, to.y + 30, { steps: 8 });
  await page.mouse.up();
  await expect(page.locator('.terms > li').first()).toContainText('CS 253');
  await expect(page.locator('.verdict')).toContainText('1 prerequisite problem');
});

test('a share link restores everything in a fresh browser', async ({ page, browser }) => {
  await page.goto(MID);
  await page.getByRole('button', { name: 'Draft my plan' }).click();
  await page.getByLabel('Remove CS 350').click();
  const plan = await page.locator('.terms > li > ul').allInnerTexts();
  const other = await (await browser.newContext()).newPage();
  await other.goto(page.url());
  expect(await other.locator('.terms > li > ul').allInnerTexts()).toEqual(plan);
  await expect(other.locator('#path')).toContainText('ending with CS 452');
  await expect(lamp(other, 'CS 253')).toBeChecked();
});

test('works with the keyboard alone', async ({ page }) => {
  await page.goto('/');
  await page.keyboard.press('Tab');
  await expect(page.getByRole('link', { name: 'Skip the map' })).toBeFocused();
  await lamp(page, 'CS 170').focus();
  await page.keyboard.press('Space');
  await expect(lamp(page, 'CS 170')).toBeChecked();
  await expect(lamp(page, 'CS 170')).toBeFocused();
  await page.keyboard.press('Tab');
  await page.keyboard.press('Enter');
  await expect(page.getByRole('region', { name: 'CS 170 details' })).toBeVisible();
});

test('never scrolls sideways', async ({ page }) => {
  for (const width of [320, 390, 768, 1024, 1440]) {
    await page.setViewportSize({ width, height: 800 });
    await page.goto(MID);
    await page.getByRole('searchbox', { name: 'Find a course' }).fill('CS 253');
    await page.getByRole('searchbox', { name: 'Find a course' }).press('Enter');
    if (await page.getByRole('button', { name: 'Draft my plan' }).isVisible()) await page.getByRole('button', { name: 'Draft my plan' }).click();
    expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth), `at ${width}px`).toBeLessThanOrEqual(0);
    await page.goto('about:blank');
  }
});

test('print view keeps the plan and drops the controls', async ({ page }) => {
  await page.goto(MID);
  await page.getByRole('button', { name: 'Draft my plan' }).click();
  await page.emulateMedia({ media: 'print' });
  await expect(page.locator('.terms')).toBeVisible();
  await expect(page.locator('.board')).toBeHidden();
  await expect(page.getByRole('button', { name: 'Draft again' })).toBeHidden();
  await expect(page.locator('.picker .print-only')).toContainText('CS 170');
});

test('counts one visit and one plan, with no cookies and no course data', async ({ page, context }) => {
  const sent: URL[] = [];
  const outside: string[] = [];
  page.on('request', (r) => {
    const url = new URL(r.url());
    if (url.port === '4999') { sent.push(url); expect(r.headers()['cookie']).toBeUndefined(); expect(r.headers()['referer']).toBeUndefined(); }
    else if (url.port !== '4173') outside.push(r.url());
  });
  await page.goto(MID);
  await page.getByRole('button', { name: 'Draft my plan' }).click();
  await page.getByRole('button', { name: 'Draft again' }).click();
  await expect.poll(() => sent.length).toBe(2);
  expect(sent.map((u) => [...u.searchParams.keys()].sort().join())).toEqual(['p,rnd', 'e,p,rnd']);
  expect(sent.map((u) => u.searchParams.get('p'))).toEqual(['/', 'plan-created']);
  expect(outside).toEqual([]);
  expect(await context.cookies()).toEqual([]);
});

test('labels a course as listed only when Atlas lists it for the chosen semester', async ({ page }) => {
  await page.goto('/#done=CS-170.CS-171.MATH-111.CS-253.CS-224.MATH-221.CS-326');
  const row = (code: string) => next(page).locator('.rows > li').filter({ has: page.getByText(code, { exact: true }) });
  await page.locator('.semester select').selectOption('Spring 2027');
  await expect(row('CS 424')).toContainText('Listed for Spring 2027.');
  await expect(row('CS 456')).not.toContainText('Listed for');
  await expect(row('CS 424').getByRole('link')).toHaveAttribute('href', 'https://atlas.emory.edu/?keyword=CS%20424&srcdb=5271');
  await page.getByLabel('Only courses listed for Spring 2027').check();
  await expect(row('CS 456')).toHaveCount(0);
  await page.locator('.semester select').selectOption('Fall 2026');
  await expect(row('CS 456')).toContainText('Listed for Fall 2026.');
});

test('plans can use summers', async ({ page }) => {
  await page.goto('/');
  await page.getByLabel('Start in').selectOption('Summer 2027');
  await page.getByLabel('Use summers').check();
  await page.getByRole('button', { name: 'Draft my plan' }).click();
  await expect(page.locator('.terms > li').first()).toContainText('Summer 2027');
  await expect(page.locator('.verdict')).toContainText('Every prerequisite is met in order.');
  await page.getByLabel('Move CS 253', { exact: true }).selectOption('0');
  await expect(page.locator('[data-course="CS 253"]')).toContainText('No official record of a summer offering.');
});

test('says when the data was last checked', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByText(/^Last checked [A-Z][a-z]+ \d+, 20\d\d/)).toBeVisible();
});

test('the owner can keep a browser out of the count', async ({ page }) => {
  const sent: string[] = [];
  page.on('request', (r) => { if (r.url().includes(':4999')) sent.push(r.url()); });
  await page.goto('/?count=off#done=CS-170');
  await expect(page.getByText('This browser is not counted.')).toBeAttached();
  await expect(page).toHaveURL(/4173\/#done=CS-170$/); // the choice never travels in a shared link
  await page.goto('about:blank');
  await page.goto('/');
  await page.getByRole('button', { name: 'Draft my plan' }).click();
  await expect(page.locator('.terms')).toBeVisible();
  expect(sent).toEqual([]);
  await page.goto('/?count=on');
  await expect.poll(() => sent.length).toBe(1);
});

test('search shows what a course needs and opens, one step at a time', async ({ page }) => {
  await page.goto('/#done=CS-171');
  const box = page.locator('#unlock'), search = box.getByRole('searchbox', { name: 'Find a course' });
  expect((await box.boundingBox())!.y).toBeLessThan((await page.locator('.board').boundingBox())!.y);
  await search.fill('cs253');
  await search.press('Enter');
  await expect(box.getByRole('heading', { name: /^CS 253/ })).toBeFocused();
  const [needs, opens] = [box.locator('.side').first(), box.locator('.side').last()];
  await expect(needs.getByRole('button', { name: 'CS 171 (completed)' })).toBeVisible();
  await expect(opens.locator('li').filter({ hasText: 'CS 350' })).toContainText('Also needs: CS 255');
  await expect(opens.locator('li').filter({ hasText: 'CS 377' })).toContainText('No other course needed.');
  await expect(opens).not.toContainText('CS 452');
  await opens.getByRole('button', { name: 'Show one step further' }).click();
  await expect(opens.locator('li').filter({ hasText: 'CS 452' })).toContainText('Needs: CS 350');
  await needs.getByRole('button', { name: 'Show one step earlier' }).click();
  await expect(needs.locator('li').filter({ hasText: /^CS 171 / })).toContainText('Needs: CS 170 or Oxford CS 170');
  await opens.getByRole('button', { name: /^CS 350/ }).click();
  await expect(box.getByRole('heading', { name: /^CS 350/ })).toBeFocused();
  await expect(opens).not.toContainText('steps away'); // a new course starts from direct links again
  await box.getByRole('button', { name: 'Close unlock results' }).click();
  await expect(box.locator('.links')).toHaveCount(0);
  await expect(search).toBeFocused();
});

test('unlock search handles unclear courses and no match', async ({ page }) => {
  await page.goto('/');
  const box = page.locator('#unlock'), search = box.getByRole('searchbox');
  await search.fill('math 250');
  await box.locator('.found button').first().click();
  await expect(box.locator('.side').first()).toContainText('Check with your advisor.');
  await search.fill('zzz');
  await expect(box).toContainText('Nothing matches “zzz”.');
});

test('the report link carries the rule and source, never the student’s courses', async ({ page }) => {
  await page.goto('/#done=CS-170.MATH-111&to=CS-452');
  const read = async (scope: ReturnType<Page['locator']>) => new URL((await scope.getByRole('link', { name: /Report a wrong prerequisite/ }).getAttribute('href'))!);
  await page.getByRole('button', { name: 'Draft my plan' }).click();
  await node(page, 'CS 350').click();
  await page.locator('#unlock').getByRole('searchbox').fill('CS 350');
  await page.locator('#unlock').getByRole('searchbox').press('Enter');
  const [a, b] = [await read(page.locator('.details')), await read(page.locator('#unlock'))];
  expect(a.href).toBe(b.href);
  expect(a.searchParams.get('body')).toContain('CS 253 and CS 255');
  expect(a.searchParams.get('body')).toMatch(/https:\/\/(atlas|college\.catalog)\.emory\.edu/);
  for (const mine of ['CS 170', 'CS-170', 'MATH 111', 'MATH-111', 'CS 452', 'CS-452', 'Spring20', 'Fall20']) expect(decodeURIComponent(a.href)).not.toContain(mine);
});

const STATES: Record<string, (page: Page) => Promise<void>> = {
  'empty page': async (page) => { await page.goto('/'); },
  'course details open': async (page) => { await page.goto(MID); await node(page, 'CS 350').click(); },
  'unlock search with every step shown': async (page) => {
    await page.goto('/#done=CS-171');
    await page.getByRole('searchbox', { name: 'Find a course' }).fill('CS 253');
    await page.getByRole('searchbox', { name: 'Find a course' }).press('Enter');
    for (const name of ['Show one step further', 'Show one step earlier']) while (await page.getByRole('button', { name }).count()) await page.getByRole('button', { name }).click();
    await page.getByRole('searchbox', { name: 'Find a course' }).fill('cs');
  },
  'broken plan with every section open': async (page) => {
    await page.goto(MID);
    await page.getByRole('button', { name: 'Draft my plan' }).click();
    await page.getByLabel('Move CS 224', { exact: true }).selectOption({ index: 3 });
    await expect(page.locator('.verdict')).toContainText('prerequisite problem');
    for (const d of await page.locator('details > summary').all()) await d.click();
  },
};
for (const scheme of ['light', 'dark'] as const) for (const [state, open] of Object.entries(STATES)) {
  test(`accessibility scan: ${state}, ${scheme}`, async ({ page }) => {
    await page.emulateMedia({ colorScheme: scheme, reducedMotion: 'reduce' });
    await open(page);
    const { violations } = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa', 'best-practice']).analyze();
    expect(violations.map((v) => `${v.id} ${v.nodes.map((n) => n.target).join(' | ')}`)).toEqual([]);
  });
}
