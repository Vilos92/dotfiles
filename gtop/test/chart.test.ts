import {describe, expect, test} from 'bun:test';

import {bar, graph, severity, type Run} from '../src/chart.ts';

const text = (runs: ReadonlyArray<Run>): string => runs.map(run => run.text).join('');

describe('bar', () => {
  test('moves in eighths of a cell', () => {
    expect(text(bar([{percent: 50, tone: 'good'}], 4))).toBe('██░░');
    expect(text(bar([{percent: 53.125, tone: 'good'}], 4))).toBe('██▏░');
  });

  test('stays inside its width when parts add up to more than 100%', () => {
    const parts = [
      {percent: 80, tone: 'good'},
      {percent: 80, tone: 'docker'}
    ] as const;
    expect(text(bar(parts, 10))).toBe('█'.repeat(10));
  });

  test('gives each part its own color', () => {
    const parts = [
      {percent: 50, tone: 'good'},
      {percent: 25, tone: 'docker'}
    ] as const;
    expect(bar(parts, 4)).toEqual([
      {text: '██', tone: 'good'},
      {text: '█', tone: 'docker'},
      {text: '░', tone: 'dim'}
    ]);
  });
});

describe('graph', () => {
  const column = (percent: number) => [{percent, tone: 'good'}] as const;

  test('stacks rows, newest on the right, with dots for space to fill', () => {
    expect(graph([column(25), column(100)], 4, 2).map(text)).toEqual([' █  ', '▄█··']);
  });

  test('keeps only the newest columns', () => {
    expect(graph([column(100), column(50), column(50)], 2, 1).map(text)).toEqual(['▄▄']);
  });

  test('shows a sliver for zero, so a reading never looks missing', () => {
    expect(graph([column(0)], 1, 1).map(text)).toEqual(['▁']);
  });
});

test('severity changes at 70% and 90%', () => {
  expect([69, 70, 89, 90].map(severity)).toEqual(['good', 'warning', 'warning', 'critical']);
});
