// Screens are re-rendered from template strings, so an element is new on every render and a CSS transition
// would never run. tw() renders a value at the one it showed last time; settle() then moves it to the new value
// on the next frame, so rings fill and digits roll between values instead of jumping.

const last = new Map<string, string>();
const pending = new Map<string, { prop: string; to: string }>();

/**
 * Inline style for a tweened property. `id` names the value across renders, `from` is the starting value the
 * first time it is shown (for example an empty ring).
 */
export function tw(id: string, prop: string, to: string, from = to): string {
  const start = last.get(id) ?? from;
  if (start !== to) pending.set(id, { prop, to });
  else last.set(id, to);
  return `${prop}:${start}`;
}
/** The attribute that lets settle() find the element again. */
export const twAttr = (id: string) => `data-tw="${id}"`;

/** Moves every tweened element to its new value. Call after the HTML is in the page. */
export function settle(root: ParentNode = document) {
  if (!pending.size) return;
  const jobs = [...pending];
  pending.clear();
  const run = () => {
    for (const [id, j] of jobs) {
      const el = root.querySelector<HTMLElement | SVGElement>(`[data-tw="${id}"]`);
      el?.style.setProperty(j.prop, j.to);
      last.set(id, j.to);
    }
  };
  // Two frames: the first lets the browser paint the start value, the second starts the transition.
  if (typeof requestAnimationFrame === 'function') requestAnimationFrame(() => requestAnimationFrame(run));
  else run();
}

/** Forget remembered values (tests, or after the user changes their targets). */
export const resetTweens = () => {
  last.clear();
  pending.clear();
};

/** The rolling digit columns for a formatted number such as "1,385". */
export function rollDigits(id: string, text: string) {
  const chars = [...text];
  return chars
    .map((ch, i) => {
      if (ch < '0' || ch > '9') return `<span class="dsep">${ch}</span>`;
      // Key each column by its place from the right so 999 to 1,000 rolls each place, not a shifted one.
      const key = `${id}-${chars.length - i}`;
      return `<span class="dcol" data-d="${ch}"><span class="dstack" ${twAttr(key)} style="${tw(key, 'transform', `translateY(${-Number(ch) * 10}%)`, 'translateY(0%)')}">${'0123456789'
        .split('')
        .map((d) => `<span>${d}</span>`)
        .join('')}</span></span>`;
    })
    .join('');
}
