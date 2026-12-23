import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { courseOf } from '../lib/catalog';
import { stateOf, type State } from '../lib/planner';
import { BOARD, EDGES, layOut, track } from './layout';

interface Props {
  done: ReadonlySet<string>;
  /** Finished courses plus the Atlanta version of any Oxford ones. */
  credit: ReadonlySet<string>;
  selected: string | null;
  path: ReadonlySet<string>;
  onSelect: (code: string) => void;
  onToggle: (code: string) => void;
}
export const STATE_WORDS: Record<State, string> = { done: 'completed', ready: 'can take next', locked: 'locked', check: 'check with your advisor' };

export function Board({ done, credit, selected, path, onSelect, onToggle }: Props) {
  const holder = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(0);
  useLayoutEffect(() => {
    const el = holder.current!;
    const read = () => setWidth(Math.floor(el.clientWidth));
    read();
    const watch = new ResizeObserver(read);
    watch.observe(el);
    return () => watch.disconnect();
  }, []);
  const layout = useMemo(() => layOut(width || 1000), [width]);
  const states = useMemo(() => new Map(BOARD.map((c) => [c, credit.has(c) ? 'done' as State : stateOf(c, done)])), [done, credit]);

  // Courses that have just become ready flash once.
  const before = useRef(states);
  const [fresh, setFresh] = useState<ReadonlySet<string>>(new Set());
  useEffect(() => {
    const now = BOARD.filter((c) => states.get(c) === 'ready' && before.current.get(c) === 'locked');
    before.current = states;
    setFresh(new Set(now));
  }, [states]);

  const near = selected && layout.boxes.has(selected) ? selected : null;
  const kind = (e: (typeof EDGES)[number]) => {
    const live = states.get(e.from) === 'done';
    const picked = near === e.from || near === e.to;
    const onPath = path.size > 1 && path.has(e.to) && (path.has(e.from) || live);
    return `track${live ? ' live' : ''}${picked ? ' picked' : ''}${onPath ? ' route' : ''}${e.optional ? ' optional' : ''}`;
  };
  // Draw the quiet tracks first so the ones that matter sit on top.
  const weight = (e: (typeof EDGES)[number]) => (near === e.from || near === e.to ? 2 : 0) + (states.get(e.from) === 'done' ? 1 : 0);
  const edges = [...EDGES].sort((a, b) => weight(a) - weight(b));

  return (
    <div className={`board${near ? ' focused' : ''}`} ref={holder} style={{ height: layout.height }} role="group" aria-label="Prerequisite map">
      {width > 0 && <>
        <svg width={layout.width} height={layout.height} aria-hidden="true">
          {edges.map((e) => <path key={`${e.from}>${e.to}`} className={kind(e)} pathLength={1} d={track(layout.boxes.get(e.from)!, layout.boxes.get(e.to)!, layout.upright)} />)}
        </svg>
        {BOARD.map((code) => {
          const b = layout.boxes.get(code)!, state = states.get(code)!, course = courseOf(code);
          const viaOxford = state === 'done' && !done.has(code);
          return (
            <div key={code} className={`node ${state}${selected === code ? ' selected' : ''}${path.has(code) && path.size > 1 ? ' route' : ''}${fresh.has(code) ? ' fresh' : ''}`} style={{ left: b.x, top: b.y, width: b.w, height: b.h }}>
              <button type="button" className="lamp" role="checkbox" aria-checked={state === 'done'} disabled={viaOxford} aria-label={`${code} completed${viaOxford ? ' through its Oxford or Z version' : ''}`} onClick={() => onToggle(code)}>
                <Mark state={state} />
              </button>
              <button type="button" className="name" aria-pressed={selected === code} aria-label={`${code}, ${course.title}, ${STATE_WORDS[state]}. Show details`} onClick={() => onSelect(code)}>
                {code}
              </button>
            </div>
          );
        })}
      </>}
    </div>
  );
}

/** State is always shown by shape as well as color. */
export function Mark({ state }: { state: State }) {
  return (
    <svg className={`mark ${state}`} viewBox="0 0 20 20" width="20" height="20" aria-hidden="true">
      <circle cx="10" cy="10" r="7.5" />
      {state === 'done' && <path d="M6.2 10.4l2.6 2.6 5-5.6" />}
      {state === 'ready' && <circle className="core" cx="10" cy="10" r="3.4" />}
      {state === 'locked' && <path d="M6.5 10h7" />}
      {state === 'check' && <path d="M8 8.2a2 2 0 1 1 2.6 1.9c-.5.2-.6.5-.6 1.2M10 13.6v.1" />}
    </svg>
  );
}
