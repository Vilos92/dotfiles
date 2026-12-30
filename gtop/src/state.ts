import {Schema} from 'effect';

import {severity, type Part, type Tone} from './chart.ts';
import {Sample, type Container, type Process} from './sample.ts';

export const tabs = ['Overview', 'CPU', 'Memory', 'Docker'] as const;
export type Tab = (typeof tabs)[number];

/** The Docker tab is last, so hiding it never renumbers the others. */
export const visibleTabs = (sample: Sample | null): ReadonlyArray<Tab> =>
  sample === null || sample.docker.state === 'absent' ? tabs.filter(tab => tab !== 'Docker') : tabs;

export const SortKey = Schema.Literals(['cpu', 'memory', 'pid', 'name']);
export type SortKey = typeof SortKey.Type;

/** The bar values on screen. They glide to a new sample instead of jumping. */
export const Levels = Schema.Struct({
  cpu: Schema.Number,
  app: Schema.Number,
  wired: Schema.Number,
  compressed: Schema.Number,
  docker: Schema.Number,
  containers: Schema.Number,
  cores: Schema.Array(Schema.Number),
  /** Each container's share of the memory all containers use, by name. */
  shares: Schema.Record(Schema.String, Schema.Number)
});
export type Levels = typeof Levels.Type;

export const emptyLevels: Levels = {
  cpu: 0,
  app: 0,
  wired: 0,
  compressed: 0,
  docker: 0,
  containers: 0,
  cores: [],
  shares: {}
};

export const Reading = Schema.Struct({
  cpu: Schema.Number,
  app: Schema.Number,
  wired: Schema.Number,
  compressed: Schema.Number,
  docker: Schema.Number,
  pressure: Sample.fields.memory.fields.pressure
});
export type Reading = typeof Reading.Type;

const MEMORY_STEP_SECONDS = 60;
/** Enough for the widest graph at one memory column per minute. */
const MAX_COLUMNS = 200;

const percent = (part: number, whole: number): number => (whole > 0 ? (100 * part) / whole : 0);

export const levelsOf = (sample: Sample, cores: ReadonlyArray<number>): Levels => {
  const {memory, docker} = sample;
  return {
    cpu: sample.cpu.user + sample.cpu.system,
    app: percent(memory.app, memory.total),
    wired: percent(memory.wired, memory.total),
    compressed: percent(memory.compressed, memory.total),
    docker: percent(docker.held, memory.total),
    containers: percent(docker.used, docker.limit),
    cores,
    shares: Object.fromEntries(
      docker.containers.map(({name, memory: used}) => [name, percent(used, docker.used)])
    )
  };
};

export const readingOf = (sample: Sample): Reading => {
  const {cpu, app, wired, compressed, docker} = levelsOf(sample, []);
  return {cpu, app, wired, compressed, docker, pressure: sample.memory.pressure};
};

const easeOut = (progress: number): number => 1 - (1 - progress) ** 3;

export const blend = (from: Levels, to: Levels, progress: number): Levels => {
  const eased = easeOut(Math.min(1, progress));
  const mix = (start: number, end: number): number => start + (end - start) * eased;
  return {
    cpu: mix(from.cpu, to.cpu),
    app: mix(from.app, to.app),
    wired: mix(from.wired, to.wired),
    compressed: mix(from.compressed, to.compressed),
    docker: mix(from.docker, to.docker),
    containers: mix(from.containers, to.containers),
    cores: to.cores.map((core, index) => mix(from.cores[index] ?? 0, core)),
    shares: Object.fromEntries(
      Object.entries(to.shares).map(([name, share]) => [name, mix(from.shares[name] ?? 0, share)])
    )
  };
};

export const pressureTone: Record<Reading['pressure'], Tone> = {
  normal: 'good',
  warning: 'warning',
  critical: 'critical',
  unknown: 'dim'
};

export const cpuParts = (value: number): ReadonlyArray<Part> => [{percent: value, tone: severity(value)}];

/** Memory in use, with Docker's share split out as in the simple view. */
export const memoryParts = (
  levels: Omit<Levels, 'cores' | 'cpu' | 'containers' | 'shares'>,
  tone: Tone
): ReadonlyArray<Part> => {
  const used = levels.app + levels.wired + levels.compressed;
  const docker = Math.min(levels.docker, used);
  return [
    {percent: used - docker, tone},
    {percent: docker, tone: 'docker'}
  ];
};

/** Memory in use by what macOS is doing with it. */
export const breakdownParts = (
  levels: Omit<Levels, 'cores' | 'cpu' | 'containers' | 'shares'>
): ReadonlyArray<Part> => [
  {percent: levels.app, tone: 'good'},
  {percent: levels.wired, tone: 'wired'},
  {percent: levels.compressed, tone: 'compressed'}
];

export const refreshesPerColumn = (interval: number): number =>
  Math.max(1, Math.round(MEMORY_STEP_SECONDS / interval));

const pressures = ['unknown', 'normal', 'warning', 'critical'] as const;

/**
 * Average readings into columns of `perColumn`, keeping the worst pressure in
 * each.
 */
export const memoryColumns = (
  readings: ReadonlyArray<Reading>,
  perColumn: number
): ReadonlyArray<Reading> => {
  const columns: Array<Reading> = [];
  for (let start = 0; start < readings.length; start += perColumn) {
    const group = readings.slice(start, start + perColumn);
    const mean = (key: Exclude<keyof Reading, 'pressure'>): number =>
      group.reduce((sum, reading) => sum + reading[key], 0) / group.length;
    columns.push({
      cpu: mean('cpu'),
      app: mean('app'),
      wired: mean('wired'),
      compressed: mean('compressed'),
      docker: mean('docker'),
      pressure: pressures[Math.max(...group.map(reading => pressures.indexOf(reading.pressure)))] ?? 'unknown'
    });
  }
  return columns;
};

/** Add a reading, dropping whole columns from the front so the rest stay put. */
export const remember = (
  readings: ReadonlyArray<Reading>,
  reading: Reading,
  perColumn: number
): ReadonlyArray<Reading> => {
  const next = [...readings, reading];
  return next.length > MAX_COLUMNS * perColumn ? next.slice(perColumn) : next;
};

export const sortProcesses = (processes: ReadonlyArray<Process>, key: SortKey): ReadonlyArray<Process> =>
  processes.toSorted((a, b) =>
    key === 'name' ? a.name.localeCompare(b.name) : key === 'pid' ? a.pid - b.pid : b[key] - a[key]
  );

/** Containers have no process ID to sort by, so that key falls back to memory. */
export const sortContainers = (
  containers: ReadonlyArray<Container>,
  key: SortKey
): ReadonlyArray<Container> =>
  containers.toSorted((a, b) =>
    key === 'name'
      ? a.name.localeCompare(b.name)
      : key === 'cpu'
        ? (b.cpu ?? 0) - (a.cpu ?? 0)
        : b.memory - a.memory
  );
