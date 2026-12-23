// Plants bugs, one at a time, in separate copies of the code and reports which tests notice.
// The working files are never touched. Copies live in .mutants/ and are removed at the end.
import { cp, mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import { spawn } from 'node:child_process';
import { availableParallelism } from 'node:os';

const P = 'src/lib/planner.ts', R = 'src/lib/rule.ts', S = 'src/lib/share.ts', D = 'src/data/courses.json', I = 'src/lib/report.ts', E = 'src/lib/explore.ts', N = 'scripts/lib/courses.mjs', L = 'scripts/lib/polite.mjs';
const BUGS = [
  ['AND is treated as OR when unlocking', P, "'all' in rule ? rule.all.every((r) => satisfied", "'all' in rule ? rule.all.some((r) => satisfied"],
  ['Missing list keeps finished courses', P, '.map((r) => missing(r, done)).filter((r) => r !== null)', '.filter((r) => r !== null)'],
  ['Prerequisites may be taken in the same semester', P, "    for (const code of codes) {\n      const course = courseOf(code);\n      if (have.has(code)) {", "    for (const code of codes) {\n      const course = courseOf(code);\n      codes.filter((c) => c !== code).forEach((c) => have.add(c));\n      if (have.has(code)) {"],
  ['Shortest path returns the longest option', P, 'a.courses.length - b.courses.length ||\n      a.steps', 'b.courses.length - a.courses.length ||\n      a.steps'],
  ['Oxford courses count even where a rule does not name them', P, "satisfied(course.rule, withCounterparts(done)) ? 'check' : 'locked'", "satisfied(course.rule, withCounterparts(done)) ? 'ready' : 'locked'"],
  ['Unclear courses are shown as ready', P, "  if (course.check) return 'check';\n", ''],
  ['CS 323 counts as a major elective', P, "new Set(['CS 323', 'CS 375R'", "new Set(['CS 375R'"],
  ['BS accepts any number of Math substitutes', P, "label: '300-level CS', accepts: (c: string) => level(c) === 3 }", "label: '300-level CS', accepts: (c: string) => level(c) === 3 || MATH_SUBSTITUTES.includes(c) }"],
  ['One course can fill two degree slots', P, 'const open = audit.find((a) => !a.course && a.slot.accepts(code));\n    if (open) open.course = code;', 'audit.filter((a) => !a.course && a.slot.accepts(code)).slice(0, 2).forEach((a) => (a.course = code));'],
  ['Mixed AND/OR without brackets is guessed', R, 'if (op && op !== next) bad(', 'if (op && op !== next && false) bad('],
  ['Share link drops the target course', S, 'if (s.target) q.push', 'if (s.target && s.plan === null) q.push'],
  ['Unlock search hides the other courses needed', P, 'also: missing(courseOf(c).rule, new Set([code]))', 'also: null'],
  ['Further steps repeat courses already shown', P, 'next.forEach((c) => seen.add(c));', 'next.slice(1).forEach((c) => seen.add(c));'],
  ['Report link sends the course title instead of our rule', I, "c.rule ? sayRule(c.rule) : 'None listed'", "c.rule ? c.title : 'None listed'"],
  ['The credits filter ignores the upper end of a range', E, 'e.credits[0] <= Number(f.credits) && Number(f.credits) <= e.credits[1]', 'e.credits[0] === Number(f.credits)'],
  ['Courses outside CS and Math claim a known rule', E, "Boolean(c && c.kind !== 'other')", 'Boolean(c) || !c'],
  ['A changed prerequisite outside CS is published without review', N, 'a.get(id).prerequisite !== b.get(id).prerequisite || ', ''],
  ['Emory’s sites are read without approval', L, '!fake && approval && ', 'false && '],
  ['One prerequisite is wrong in the data (CS 442 needs CS 325)', D, null, (json) => { const d = JSON.parse(json); d.courses.find((c) => c.code === 'CS 442').rule = { course: 'CS 325' }; return JSON.stringify(d); }],
];

const ROOT = '.mutants';
const run = (cwd, ...files) => new Promise((resolve) => {
  const p = spawn(process.execPath, ['../../node_modules/vitest/vitest.mjs', 'run', ...files], { cwd, env: { ...process.env, HISTORIES: '2000', CI: '1' } });
  let out = '';
  p.stdout.on('data', (d) => (out += d)); p.stderr.on('data', (d) => (out += d));
  p.on('close', (code) => resolve({ failed: code !== 0, ran: /Tests\s+.*\d+ (failed|passed)/.test(out), out }));
});
async function test(name, edit) {
  const dir = `${ROOT}/${name}`;
  await mkdir(dir, { recursive: true });
  await Promise.all(['src/lib', 'src/data', 'scripts/lib', 'tests', 'vitest.config.ts', 'tsconfig.json', 'package.json'].map((f) => cp(f, `${dir}/${f}`, { recursive: true })));
  if (edit) await edit(dir);
  const [unit, brute] = await Promise.all([run(dir, 'tests/planner.test.ts', 'tests/explore.test.ts', 'tests/data.test.ts'), run(dir, 'tests/bruteforce.test.ts')]);
  // A suite that could not even start must not be mistaken for a caught bug.
  if (!unit.ran || !brute.ran) throw new Error(`${name}: the tests did not run\n${unit.out}\n${brute.out}`);
  return { unit: unit.failed, brute: brute.failed };
}

await rm(ROOT, { recursive: true, force: true });
try {
  const clean = await test('clean', null);
  if (clean.unit || clean.brute) throw new Error('The unmodified copy fails its tests, so results would mean nothing.');
  const results = [];
  const queue = BUGS.map((b, i) => [i, b]);
  const workers = Math.max(1, Math.min(4, Math.floor(availableParallelism() / 3)));
  await Promise.all(Array.from({ length: workers }, async () => {
    for (let job; (job = queue.shift());) {
      const [i, [title, file, from, to]] = job;
      results[i] = { title, ...(await test(`bug-${i + 1}`, async (dir) => {
        const before = (await readFile(`${dir}/${file}`, 'utf8')).replace(/\r\n/g, '\n');
        const after = from === null ? to(before) : before.replace(from, () => to);
        if (after === before) throw new Error(`Bug ${i + 1} did not apply`);
        await writeFile(`${dir}/${file}`, after);
      })) };
    }
  }));
  results.forEach((r, i) => console.log(`${String(i + 1).padStart(2)}. ${r.unit || r.brute ? 'caught' : 'MISSED'}  unit:${r.unit ? 'yes' : 'no '}  brute:${r.brute ? 'yes' : 'no '}  ${r.title}`));
  const n = (f) => results.filter(f).length;
  const summary = { planted: results.length, caught: n((r) => r.unit || r.brute), byUnitTests: n((r) => r.unit), byBruteForce: n((r) => r.brute) };
  console.log(`Caught ${summary.caught} of ${summary.planted} (unit tests ${summary.byUnitTests}, brute-force checker ${summary.byBruteForce}).`);
  await mkdir('reports', { recursive: true });
  await writeFile('reports/planted-bugs.json', `${JSON.stringify({ ...summary, results }, null, 1)}\n`);
  if (summary.caught < summary.planted) process.exitCode = 1;
} finally {
  await rm(ROOT, { recursive: true, force: true });
}
