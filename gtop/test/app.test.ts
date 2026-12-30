import {expect, test} from 'bun:test';
import {rmSync} from 'node:fs';
import {tmpdir} from 'node:os';

import {BunServices} from '@effect/platform-bun';
import {OpenTuiTest} from '@effect/ui-opentui/testing';
import {Effect} from 'effect';

import {App} from '../src/app.ts';

const WIDTH = 100;
const HEIGHT = 45;
const GLIDE_TIME = '600 millis';

const mount = (script: string) =>
  Effect.gen(function* () {
    const app = yield* OpenTuiTest.mount(
      App,
      {script, interval: 3, width: WIDTH, height: HEIGHT},
      {width: WIDTH, height: HEIGHT}
    );
    yield* Effect.sleep(GLIDE_TIME);
    yield* app.settle;
    return app;
  });

const run = <A, E>(effect: Effect.Effect<A, E, any>): Promise<A> =>
  Effect.runPromise(effect.pipe(Effect.scoped, Effect.provide(BunServices.layer)) as Effect.Effect<A, E>);

const fixture = `${import.meta.dir}/feed-fixture.sh`;

/** Where some text is on screen, for clicking it. */
const find = (frame: string, text: string): {x: number; y: number} => {
  const lines = frame.split('\n');
  const y = lines.findIndex(line => line.includes(text));
  return {x: lines[y]?.indexOf(text) ?? -1, y};
};

const processOrder = (frame: string): ReadonlyArray<string> =>
  ['busy', 'large', 'middle'].toSorted((a, b) => find(frame, a).y - find(frame, b).y);

test('the overview shows CPU, memory, processes and Docker', async () => {
  const frame = await run(mount(fixture).pipe(Effect.flatMap(app => app.render)));
  expect(frame).toContain('40%  user 30%, system 10%');
  expect(frame).toContain('Memory  16.0 of 32 GB');
  expect(frame).toContain('3 running, 1 stopped');
  expect(frame).toContain('containers use 2.0 of 8.0 GB');
});

test('tabs open by click and by key', async () => {
  const frames = await run(
    Effect.gen(function* () {
      const app = yield* mount(fixture);
      const tab = find(yield* app.render, '3 Memory');
      yield* app.click(tab.x, tab.y);
      const clicked = yield* app.render;
      yield* app.pressKey('2');
      return {clicked, pressed: yield* app.render};
    })
  );
  expect(frames.clicked).toContain('holds 4.0 GB, containers use 2.0 GB');
  expect(frames.pressed).toContain('Core 1');
});

test('a click on a column heading sorts the list', async () => {
  const frames = await run(
    Effect.gen(function* () {
      const app = yield* mount(fixture);
      yield* app.pressKey('3');
      const before = yield* app.render;
      const heading = find(before, 'CPU   PID');
      yield* app.click(heading.x, heading.y);
      return {before, after: yield* app.render};
    })
  );
  expect(processOrder(frames.before)).toEqual(['large', 'middle', 'busy']);
  expect(processOrder(frames.after)).toEqual(['busy', 'middle', 'large']);
});

test('the Docker tab lists containers with their share of memory', async () => {
  const frames = await run(
    Effect.gen(function* () {
      const app = yield* mount(fixture);
      yield* app.pressKey('4');
      const byMemory = yield* app.render;
      const heading = find(byMemory, 'CPU   Container');
      yield* app.click(heading.x, heading.y);
      return {byMemory, byCpu: yield* app.render};
    })
  );
  // `web` holds 1.5 of the 2 GB in use, so three quarters of its bar is full.
  expect(frames.byMemory).toMatch(/1\.5 GB {2}█{12}░{4} {7}- {3}web +Up 3 days \(healthy\)/);
  expect(find(frames.byMemory, 'web').y).toBeLessThan(find(frames.byMemory, 'small-busy').y);
  expect(find(frames.byCpu, 'web').y).toBeGreaterThan(find(frames.byCpu, 'small-busy').y);
});

test('without Docker there is no Docker tab, by click or by key', async () => {
  const frame = await run(
    Effect.gen(function* () {
      const app = yield* mount(`${import.meta.dir}/no-docker-fixture.sh`);
      yield* app.pressKey('4');
      return yield* app.render;
    })
  );
  expect(frame).not.toContain('Docker');
  expect(frame).toContain('Top CPU');
});

test('starts the readings again after they stop', async () => {
  const frame = await run(
    Effect.gen(function* () {
      const marker = `${tmpdir()}/gtop-test-${process.pid}`;
      process.env.GTOP_TEST_MARKER = marker;
      const app = yield* mount(`${import.meta.dir}/failing-once-fixture.sh`);
      const stopped = yield* app.render;
      yield* Effect.sleep('6 seconds');
      yield* app.settle;
      rmSync(marker, {force: true});
      return {stopped, restarted: yield* app.render};
    })
  );
  expect(frame.stopped).toContain('No readings.');
  expect(frame.restarted).toContain('Memory  16.0 of 32 GB');
}, 15_000);

test('says so when the readings stop', async () => {
  const frame = await run(mount('/usr/bin/false').pipe(Effect.flatMap(app => app.render)));
  expect(frame).toContain('No readings.');
});
