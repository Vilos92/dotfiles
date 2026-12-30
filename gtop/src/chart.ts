/**
 * Bars and graphs as runs of colored text. Nothing here knows about the
 * terminal, so tests can compare plain values.
 */
export type Tone =
  'plain' | 'dim' | 'accent' | 'good' | 'warning' | 'critical' | 'docker' | 'wired' | 'compressed';
export type Run = {readonly text: string; readonly tone: Tone};
/** A slice of a bar or of one graph column, as a percentage of the whole. */
export type Part = {readonly percent: number; readonly tone: Tone};

const RIGHTWARD = ['', '▏', '▎', '▍', '▌', '▋', '▊', '▉', '█'];
const UPWARD = ['', '▁', '▂', '▃', '▄', '▅', '▆', '▇', '█'];
const STEPS_PER_CELL = 8;
const WARNING_PERCENT = 70;
const CRITICAL_PERCENT = 90;

export const severity = (percent: number): Tone =>
  percent >= CRITICAL_PERCENT ? 'critical' : percent >= WARNING_PERCENT ? 'warning' : 'good';

const joinRuns = (runs: ReadonlyArray<Run>): ReadonlyArray<Run> => {
  const joined: Array<Run> = [];
  for (const run of runs) {
    const last = joined.at(-1);
    if (run.text === '') {
      continue;
    }
    if (last?.tone === run.tone) {
      joined[joined.length - 1] = {text: last.text + run.text, tone: run.tone};
    } else {
      joined.push(run);
    }
  }
  return joined;
};

/** The tone of the part covering a height or offset, given in percent. */
const toneAt = (parts: ReadonlyArray<Part>, percent: number): Tone => {
  let end = 0;
  for (const part of parts) {
    end += part.percent;
    if (percent < end) {
      return part.tone;
    }
  }
  return parts.at(-1)?.tone ?? 'dim';
};

const total = (parts: ReadonlyArray<Part>): number =>
  Math.min(
    100,
    parts.reduce((sum, part) => sum + part.percent, 0)
  );

/**
 * A bar `width` cells wide. Its end moves in eighths of a cell; the borders
 * between parts fall on whole cells, since one cell shows one block color.
 */
export const bar = (parts: ReadonlyArray<Part>, width: number): ReadonlyArray<Run> => {
  const steps = Math.round((total(parts) / 100) * width * STEPS_PER_CELL);
  const whole = Math.floor(steps / STEPS_PER_CELL);
  const partial = RIGHTWARD[steps % STEPS_PER_CELL] ?? '';
  const cells = Array.from({length: whole}, (_, cell) => ({
    text: '█',
    tone: toneAt(parts, ((cell + 0.5) / width) * 100)
  }));
  return joinRuns([
    ...cells,
    {text: partial, tone: cells.at(-1)?.tone ?? parts[0]?.tone ?? 'dim'},
    {text: '░'.repeat(width - whole - (partial === '' ? 0 : 1)), tone: 'dim'}
  ]);
};

/**
 * A graph with one column per entry, newest on the right, as rows from top to
 * bottom. The scale is always 0 to 100%, so quiet stays low. Dots mark the
 * space still to fill.
 */
export const graph = (
  columns: ReadonlyArray<ReadonlyArray<Part>>,
  width: number,
  height: number
): ReadonlyArray<ReadonlyArray<Run>> => {
  const shown = columns.slice(-width);
  const levels = shown.map(parts => Math.max(1, Math.round((total(parts) / 100) * height * STEPS_PER_CELL)));
  return Array.from({length: height}, (_, row) => {
    const below = height - 1 - row;
    return joinRuns([
      ...shown.map((parts, column) => {
        const filled = Math.min(STEPS_PER_CELL, Math.max(0, (levels[column] ?? 0) - below * STEPS_PER_CELL));
        return {text: UPWARD[filled] || ' ', tone: toneAt(parts, ((below + 0.5) / height) * 100)};
      }),
      {text: (below === 0 ? '·' : ' ').repeat(width - shown.length), tone: 'dim'}
    ]);
  });
};
