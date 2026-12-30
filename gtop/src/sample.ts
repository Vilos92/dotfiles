import {Schema} from 'effect';

export const Process = Schema.Struct({
  pid: Schema.Number,
  name: Schema.String,
  /** Share of the whole Mac, 0 to 100. */
  cpu: Schema.Number,
  memory: Schema.Number
});
export type Process = typeof Process.Type;

export const Container = Schema.Struct({
  name: Schema.String,
  /** Docker's own words, such as `Up 3 days (healthy)`. */
  status: Schema.String,
  memory: Schema.Number,
  /** Share of the whole Mac, or null until there are two readings to compare. */
  cpu: Schema.NullOr(Schema.Number)
});
export type Container = typeof Container.Type;

/** One line of `gtop --json`. Memory is in bytes. */
export const Sample = Schema.Struct({
  /** `starting` has no CPU or processes yet, `partial` no CPU per process. */
  stage: Schema.Literals(['starting', 'partial', 'final']),
  host: Schema.String,
  uptime: Schema.String,
  clock: Schema.String,
  cores: Schema.Number,
  load: Schema.Array(Schema.Number),
  cpu: Schema.Struct({user: Schema.Number, system: Schema.Number}),
  memory: Schema.Struct({
    total: Schema.Number,
    app: Schema.Number,
    wired: Schema.Number,
    compressed: Schema.Number,
    swap: Schema.Number,
    pressure: Schema.Literals(['normal', 'warning', 'critical', 'unknown'])
  }),
  docker: Schema.Struct({
    state: Schema.Literals(['absent', 'stopped', 'running']),
    running: Schema.Number,
    stopped: Schema.Number,
    used: Schema.Number,
    limit: Schema.Number,
    held: Schema.Number,
    containers: Schema.Array(Container)
  }),
  processes: Schema.Array(Process)
});
export type Sample = typeof Sample.Type;

const GB = 1024 ** 3;
const MB = 1024 ** 2;

export const gigabytes = (bytes: number): string => (bytes / GB).toFixed(1);

export const size = (bytes: number): string =>
  bytes >= GB ? `${gigabytes(bytes)} GB` : `${Math.round(bytes / MB)} MB`;

export const duration = (seconds: number): string =>
  seconds < 60 ? `${seconds}s` : `${Math.round(seconds / 60)} min`;

export const memoryUsed = ({memory}: Sample): number => memory.app + memory.wired + memory.compressed;
