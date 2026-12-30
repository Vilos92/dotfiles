import {cpus} from 'node:os';

import {Effect, Schema, Stream} from 'effect';
import {ChildProcess, ChildProcessSpawner} from 'effect/process';

import {Sample} from './sample.ts';

const decode = Schema.decodeUnknownEffect(Schema.fromJsonString(Sample));

/** Returns a reader for how busy each core was since the reader's last call. */
const makeCoreMeter = (): (() => ReadonlyArray<number>) => {
  const read = () =>
    cpus().map(({times}) => ({
      idle: times.idle,
      all: times.user + times.nice + times.sys + times.idle + times.irq
    }));
  let last = read();
  return () => {
    const now = read();
    const usage = now.map((core, index) => {
      const before = last[index] ?? {idle: 0, all: 0};
      const elapsed = core.all - before.all;
      return elapsed > 0 ? 100 * (1 - (core.idle - before.idle) / elapsed) : 0;
    });
    last = now;
    return usage;
  };
};

export type Update = {readonly sample: Sample; readonly cores: ReadonlyArray<number>};

/** Samples from `gtop --json`, for as long as the stream runs. */
export const feed = (script: string, interval: number) =>
  Stream.unwrap(
    Effect.gen(function* () {
      const spawner = yield* ChildProcessSpawner.ChildProcessSpawner;
      const meter = makeCoreMeter();
      const handle = yield* spawner.spawn(
        ChildProcess.make(script, ['--json', '--interval', String(interval)], {
          stdin: 'ignore',
          stderr: 'ignore'
        })
      );
      return handle.stdout.pipe(
        Stream.decodeText(),
        Stream.splitLines,
        Stream.mapEffect(line => decode(line)),
        Stream.map((sample): Update => ({sample, cores: meter()}))
      );
    })
  );
