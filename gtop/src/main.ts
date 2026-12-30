import {BunRuntime, BunServices} from '@effect/platform-bun';
import {OpenTuiHost} from '@effect/ui-opentui';
import {Effect} from 'effect';

import {App} from './app.ts';

const DEFAULT_INTERVAL = 3;
const DEFAULT_WIDTH = 100;
const DEFAULT_HEIGHT = 40;

// The gtop script sets both. The defaults are for `bun start` in this folder.
const script = process.env.GTOP_SCRIPT ?? `${import.meta.dir}/../../zsh/.local/bin/gtop`;
const interval = Number(process.env.GTOP_INTERVAL ?? DEFAULT_INTERVAL);

OpenTuiHost.run(App, {
  script,
  interval,
  width: process.stdout.columns ?? DEFAULT_WIDTH,
  height: process.stdout.rows ?? DEFAULT_HEIGHT
}).pipe(Effect.provide(BunServices.layer), BunRuntime.runMain);
