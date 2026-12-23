import { byCode, courseOf } from '../lib/catalog';
import { coursesIn, type Rule } from '../lib/rule';

/** Courses on the board: every regularly described CS course with a readable rule, and required Math. */
export const BOARD = [
  'MATH 111', 'MATH 112', 'MATH 221',
  'CS 110', 'CS 170', 'CS 171', 'CS 211', 'CS 224', 'CS 253', 'CS 255', 'CS 312', 'CS 315', 'CS 323', 'CS 325', 'CS 326', 'CS 329',
  'CS 334', 'CS 350', 'CS 355', 'CS 370', 'CS 371W', 'CS 377', 'CS 424', 'CS 441', 'CS 442', 'CS 443', 'CS 444', 'CS 452', 'CS 455',
  'CS 456', 'CS 460', 'CS 463', 'CS 470', 'CS 480',
].filter((c) => byCode.has(c));
const onBoard = new Set(BOARD);

export interface Edge { from: string; to: string; optional: boolean }
function linksOf(code: string): Edge[] {
  const out: Edge[] = [];
  const walk = (rule: Rule | null, optional: boolean) => {
    if (!rule) return;
    if ('course' in rule) { if (onBoard.has(rule.course)) out.push({ from: rule.course, to: code, optional }); return; }
    if ('all' in rule) { rule.all.forEach((r) => walk(r, optional)); return; }
    const visible = rule.any.filter((r) => coursesIn(r).some((c) => onBoard.has(c)));
    visible.forEach((r) => walk(r, visible.length > 1));
  };
  walk(courseOf(code).rule, false);
  return out;
}
const all = new Map(BOARD.map((c) => [c, linksOf(c)]));
const reaches = (from: string, to: string): boolean => all.get(to)!.some((e) => !e.optional && (e.from === from || reaches(from, e.from)));
/** Leave out a link that another required link already implies (CS 326 names CS 170, but CS 253 needs it anyway). */
export const EDGES: Edge[] = BOARD.flatMap((c) => {
  const links = all.get(c)!;
  return links.filter((e) => e.optional || !links.some((o) => o !== e && !o.optional && reaches(e.from, o.from)));
});

const depth = new Map<string, number>();
const depthOf = (code: string): number => {
  const known = depth.get(code);
  if (known !== undefined) return known;
  const d = Math.max(-1, ...all.get(code)!.map((e) => depthOf(e.from))) + 1;
  depth.set(code, d);
  return d;
};
BOARD.forEach(depthOf);

/** Order each column by the average position of its neighbors, repeated, to keep tracks from crossing. */
export const RANKS: string[][] = (() => {
  const ranks: string[][] = [];
  BOARD.forEach((c) => (ranks[depth.get(c)!] ??= []).push(c));
  const at = new Map<string, number>();
  const index = () => ranks.forEach((r) => r.forEach((c, i) => at.set(c, (i + 0.5) / r.length)));
  index();
  for (let pass = 0; pass < 24; pass++) {
    const down = pass % 2 === 0;
    for (const rank of down ? ranks : [...ranks].reverse()) {
      const score = new Map(rank.map((c) => {
        const near = EDGES.filter((e) => (down ? e.to : e.from) === c).map((e) => at.get(down ? e.from : e.to)!);
        return [c, near.length ? near.reduce((a, b) => a + b, 0) / near.length : at.get(c)!];
      }));
      rank.sort((a, b) => score.get(a)! - score.get(b)!);
      index();
    }
  }
  return ranks;
})();

export interface Box { x: number; y: number; w: number; h: number }
export interface Layout { boxes: Map<string, Box>; width: number; height: number; upright: boolean }

export function layOut(width: number): Layout {
  const boxes = new Map<string, Box>();
  const upright = width < 700;
  if (upright) {
    const gap = 10, per = 3, w = (width - gap * (per + 1)) / per, h = 40;
    let y = 14;
    for (const rank of RANKS) {
      for (let i = 0; i < rank.length; i += per) {
        const row = rank.slice(i, i + per);
        const inset = (width - row.length * w - (row.length - 1) * gap) / 2;
        row.forEach((c, k) => boxes.set(c, { x: inset + k * (w + gap), y, w, h }));
        y += h + 12;
      }
      y += 26;
    }
    return { boxes, width, height: y - 24, upright };
  }
  const h = 40, pitch = 47, tallest = Math.max(...RANKS.map((r) => r.length));
  const col = width / RANKS.length, w = Math.min(136, col - 48), height = tallest * pitch + 28;
  RANKS.forEach((rank, i) => rank.forEach((c, k) => {
    const step = (height - 20) / rank.length;
    boxes.set(c, { x: i * col + (col - w) / 2, y: 10 + step * (k + 0.5) - h / 2, w, h });
  }));
  return { boxes, width, height, upright };
}

export function track(a: Box, b: Box, upright: boolean): string {
  if (upright) {
    const x1 = a.x + a.w / 2, y1 = a.y + a.h, x2 = b.x + b.w / 2, y2 = b.y, m = Math.min(28, (y2 - y1) / 2);
    return `M${x1} ${y1}C${x1} ${y1 + m} ${x2} ${y2 - m} ${x2} ${y2}`;
  }
  // Straight, 45-degree, straight: the way track is drawn on a signal panel.
  const x1 = a.x + a.w, y1 = a.y + a.h / 2, x2 = b.x, y2 = b.y + b.h / 2, dx = x2 - x1, dy = y2 - y1;
  const run = Math.min(Math.abs(dy), dx - 16), lead = (dx - run) / 2;
  return `M${x1} ${y1}H${x1 + lead}L${x2 - lead} ${y2}H${x2}`;
}
