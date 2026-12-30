import {expect, test} from 'bun:test';

import {
  blend,
  emptyLevels,
  memoryColumns,
  memoryParts,
  refreshesPerColumn,
  remember,
  type Reading
} from '../src/state.ts';

const reading = (app: number, pressure: Reading['pressure'] = 'normal'): Reading => ({
  cpu: 0,
  app,
  wired: 0,
  compressed: 0,
  docker: 0,
  pressure
});

test('a glide ends exactly on the new value', () => {
  const to = {...emptyLevels, cpu: 40, cores: [10, 20]};
  expect(blend(emptyLevels, to, 0).cpu).toBe(0);
  expect(blend(emptyLevels, to, 1)).toEqual(to);
});

test('Docker is split out of the memory in use, never added to it', () => {
  const levels = {app: 40, wired: 10, compressed: 10, docker: 50};
  expect(memoryParts(levels, 'good')).toEqual([
    {percent: 10, tone: 'good'},
    {percent: 50, tone: 'docker'}
  ]);
  expect(memoryParts({...levels, docker: 90}, 'good')[0]?.percent).toBe(0);
});

test('memory columns average their readings and keep the worst pressure', () => {
  const columns = memoryColumns([reading(10), reading(30, 'critical'), reading(50)], 2);
  expect(columns.map(({app, pressure}) => [app, pressure])).toEqual([
    [20, 'critical'],
    [50, 'normal']
  ]);
});

test('old readings leave in whole columns, so the graph does not shift', () => {
  let readings: ReadonlyArray<Reading> = [];
  for (let index = 0; index < 401; index++) {
    readings = remember(readings, reading(index), 2);
  }
  expect(readings.length).toBe(399);
  expect(readings[0]?.app).toBe(2);
});

test('a memory column covers about a minute', () => {
  expect([1, 3, 60, 300].map(refreshesPerColumn)).toEqual([60, 20, 1, 1]);
});
