import {OpenTui, OpenTuiCommand, OpenTuiSubscription} from '@effect/ui-opentui';
import {RGBA, TextAttributes} from '@opentui/core';
import {Effect, Schedule, Schema, Stream} from 'effect';
import {Head, Subscription, UiSchema} from 'effect/ui';

import {bar, graph, type Part, type Run, type Tone} from './chart.ts';
import {feed} from './feed.ts';
import {duration, gigabytes, memoryUsed, Sample, size, type Container, type Process} from './sample.ts';
import {
  blend,
  breakdownParts,
  cpuParts,
  emptyLevels,
  Levels,
  levelsOf,
  memoryColumns,
  memoryParts,
  pressureTone,
  Reading,
  readingOf,
  refreshesPerColumn,
  remember,
  SortKey,
  sortContainers,
  sortProcesses,
  tabs,
  visibleTabs,
  type Tab
} from './state.ts';

const LABEL_WIDTH = 10;
/** Room to the right of a chart for its longest caption. */
const CAPTION_WIDTH = 50;
const MIN_CHART_WIDTH = 16;
const MAX_CHART_WIDTH = 60;
const TWO_COLUMN_WIDTH = 90;
const MAX_GRAPH_HEIGHT = 8;
/** Rows that a tab's graph leaves for its process list. */
const MIN_LIST_HEIGHT = 10;
/** Rows on the CPU and Memory tabs besides the graph, the cores and the list. */
const FIXED_ROWS = 11;
/** Cells for a container's share of memory. */
const SHARE_WIDTH = 16;
/** Room for the heading `Container ▾`. */
const NAME_HEADING_WIDTH = 11;
const OVERVIEW_LIST_SIZE = 5;
const FEED_RETRY_DELAY = '5 seconds';
const GLIDE_FRAMES = 10;
const GLIDE_FRAME_MS = 30;

// Nerd Font glyphs, escaped because most editors cannot show them.
const icons = {
  host: '\u{f0035}',
  cpu: '\u{f061a}',
  memory: '\u{f035b}',
  topCpu: '\u{f0238}',
  topMemory: '\u{f0128}',
  docker: '\u{f0868}'
};

// Palette slots, not fixed colors, so the app follows the terminal's theme.
const colors: Record<Exclude<Tone, 'plain' | 'dim'>, RGBA> = {
  critical: RGBA.fromIndex(1),
  good: RGBA.fromIndex(2),
  warning: RGBA.fromIndex(3),
  docker: RGBA.fromIndex(4),
  compressed: RGBA.fromIndex(5),
  accent: RGBA.fromIndex(6),
  wired: RGBA.fromIndex(6)
};
const plainText = RGBA.defaultForeground();

export const Message = UiSchema.TaggedEnum({
  Sampled: {sample: Sample, cores: Schema.Array(Schema.Number)},
  LostFeed: {},
  Glided: {progress: Schema.Number},
  PickedTab: {tab: Schema.Number},
  SteppedTab: {step: Schema.Number},
  PickedSort: {key: SortKey},
  Resized: {width: Schema.Number, height: Schema.Number},
  RequestedQuit: {}
});
type Message = typeof Message.Type;

const Model = Schema.Struct({
  tab: Schema.Number,
  width: Schema.Number,
  height: Schema.Number,
  sample: Schema.NullOr(Sample),
  lostFeed: Schema.Boolean,
  readings: Schema.Array(Reading),
  /** Finished samples so far. Each one starts a glide. */
  refreshes: Schema.Number,
  from: Levels,
  to: Levels,
  progress: Schema.Number,
  /** The sort of each tab's list. */
  cpuSort: SortKey,
  memorySort: SortKey,
  dockerSort: SortKey
});
type Model = typeof Model.Type;

const Props = Schema.Struct({
  script: Schema.String,
  interval: Schema.Number,
  width: Schema.Number,
  height: Schema.Number
});
type Props = typeof Props.Type;

type H = OpenTui.H<Message>;

const styleOf = (tone: Tone) =>
  tone === 'dim'
    ? {fg: plainText, attributes: TextAttributes.DIM}
    : {fg: tone === 'plain' ? plainText : colors[tone]};

const run = (text: string, tone: Tone = 'plain'): Run => ({text, tone});

const line = (h: H, runs: ReadonlyArray<Run>) =>
  h.text
    .style({wrapMode: 'none', height: 1, selectable: false})
    .children(...runs.map(({text, tone}) => h.span.style(styleOf(tone)).children(text)));

const label = (text: string): Run => run(`  ${text.padEnd(LABEL_WIDTH)}`);

const heading = (h: H, icon: string, title: string, note: string) =>
  h.text
    .style({wrapMode: 'none', height: 1, marginTop: 1})
    .children(
      h.span.style({fg: colors.accent, attributes: TextAttributes.BOLD}).children(`${icon} ${title}`),
      h.span.style(styleOf('dim')).children(`  ${note}`)
    );

const percentText = (value: number): string => ` ${value.toFixed(0).padStart(3)}%`;

const barLine = (h: H, name: string, parts: ReadonlyArray<Part>, width: number, value: string, note = '') =>
  line(h, [label(name), ...bar(parts, width), run(value), run(`  ${note}`, 'dim')]);

const graphLines = (
  h: H,
  columns: ReadonlyArray<ReadonlyArray<Part>>,
  width: number,
  height: number,
  span: string
) =>
  graph(columns, width, height).map((runs, row) =>
    line(h, [
      label(row === height - 1 ? 'History' : ''),
      ...runs,
      run(row === height - 1 ? `  ${span}` : '', 'dim')
    ])
  );

const chartWidth = (model: Model): number =>
  Math.max(MIN_CHART_WIDTH, Math.min(MAX_CHART_WIDTH, model.width - LABEL_WIDTH - CAPTION_WIDTH));

const tallGraphHeight = (model: Model, otherRows: number): number =>
  Math.max(1, Math.min(MAX_GRAPH_HEIGHT, model.height - FIXED_ROWS - otherRows - MIN_LIST_HEIGHT));

const spanText = (columns: number, width: number, readings: number, interval: number, perColumn: number) => {
  const step = interval * perColumn;
  const seconds = columns > width ? width * step : readings * interval;
  return `last ${duration(seconds)}, ${duration(step)} steps`;
};

const cpuSection = (h: H, props: Props, model: Model, sample: Sample, levels: Levels, height: number) => {
  const width = chartWidth(model);
  const waiting = sample.stage === 'starting';
  const count = model.readings.length;
  return [
    heading(h, icons.cpu, 'CPU', `${sample.cores} cores`),
    waiting
      ? barLine(h, 'Used', [], width, '     ', 'measuring...')
      : barLine(
          h,
          'Used',
          cpuParts(levels.cpu),
          width,
          percentText(sample.cpu.user + sample.cpu.system),
          `user ${sample.cpu.user.toFixed(0)}%, system ${sample.cpu.system.toFixed(0)}%`
        ),
    line(h, [
      label('Load'),
      run(sample.load.map(load => load.toFixed(2)).join('  ')),
      run('  (1, 5, 15 min)', 'dim')
    ]),
    ...graphLines(
      h,
      model.readings.map(reading => cpuParts(reading.cpu)),
      width,
      height,
      spanText(count, width, count, props.interval, 1)
    )
  ];
};

const memoryHeading = (h: H, sample: Sample) =>
  heading(
    h,
    icons.memory,
    'Memory',
    `${gigabytes(memoryUsed(sample))} of ${(sample.memory.total / 1024 ** 3).toFixed(0)} GB`
  );

const memoryPercent = (sample: Sample): string =>
  percentText((100 * memoryUsed(sample)) / sample.memory.total);

const pressureLine = (h: H, {memory}: Sample) =>
  line(h, [label('Pressure'), run(memory.pressure, pressureTone[memory.pressure])]);

const memorySection = (h: H, props: Props, model: Model, sample: Sample, levels: Levels) => {
  const width = chartWidth(model);
  const {memory} = sample;
  const perColumn = refreshesPerColumn(props.interval);
  const columns = memoryColumns(model.readings, perColumn);
  return [
    memoryHeading(h, sample),
    barLine(
      h,
      'Used',
      memoryParts(levels, pressureTone[memory.pressure]),
      width,
      memoryPercent(sample),
      `app ${gigabytes(memory.app)}, wired ${gigabytes(memory.wired)}, compressed ${gigabytes(memory.compressed)} GB`
    ),
    pressureLine(h, sample),
    line(h, [label('Swap'), run(size(memory.swap))]),
    ...graphLines(
      h,
      columns.map(column => [
        {percent: column.app + column.wired + column.compressed, tone: pressureTone[column.pressure]}
      ]),
      width,
      1,
      spanText(columns.length, width, model.readings.length, props.interval, perColumn)
    )
  ];
};

const dockerSection = (h: H, model: Model, {docker, stage}: Sample, levels: Levels, heldNote: string) => {
  if (docker.state === 'absent') {
    return [];
  }
  if (docker.state === 'stopped') {
    return [heading(h, icons.docker, 'Docker', 'not running')];
  }
  return [
    heading(h, icons.docker, 'Docker', `${docker.running} running, ${docker.stopped} stopped`),
    barLine(
      h,
      'Used',
      cpuParts(levels.containers),
      chartWidth(model),
      percentText((100 * docker.used) / docker.limit),
      `containers use ${gigabytes(docker.used)} of ${gigabytes(docker.limit)} GB`
    ),
    line(h, [
      label('Held'),
      stage === 'starting' ? run('measuring...', 'dim') : run(size(docker.held), 'docker'),
      run(stage === 'starting' ? '' : `  ${heldNote}`, 'dim')
    ])
  ];
};

const processLine = (h: H, process: Process, main: SortKey, measured: boolean) => {
  const cpu = (measured ? `${process.cpu.toFixed(1)}%` : '-').padStart(7);
  const memory = size(process.memory).padStart(7);
  const [first, second] = main === 'memory' ? [memory, cpu] : [cpu, memory];
  return line(h, [
    run(`  ${first}`),
    run(`   ${second}   ${String(process.pid).padEnd(5)}`, 'dim'),
    run(`  ${process.name}`)
  ]);
};

/** The short list on the overview. It keeps its height while it waits. */
const topList = (h: H, sample: Sample, key: 'cpu' | 'memory') => {
  const isCpu = key === 'cpu';
  const ready = sample.stage === 'final' || (!isCpu && sample.stage === 'partial');
  const processes = ready ? sortProcesses(sample.processes, key).slice(0, OVERVIEW_LIST_SIZE) : [];
  return [
    heading(
      h,
      isCpu ? icons.topCpu : icons.topMemory,
      isCpu ? 'Top CPU' : 'Top mem',
      ` ${(isCpu ? 'Memory' : 'CPU').padStart(7)}   PID    Process`
    ),
    ...Array.from({length: OVERVIEW_LIST_SIZE}, (_, row) => {
      const process = processes[row];
      return process
        ? processLine(h, process, key, sample.stage === 'final')
        : line(h, [run(row === 0 && !ready ? '  measuring...' : ' ', 'dim')]);
    })
  ];
};

/** A column heading that sorts its list when clicked. */
const sortCell = (
  h: H,
  sort: SortKey,
  key: SortKey,
  title: string,
  width: number,
  align: 'left' | 'right'
) => {
  const active = key === sort;
  const text = active ? `${title} ▾` : title;
  return h.text
    .style({
      width,
      height: 1,
      wrapMode: 'none',
      selectable: false,
      fg: active ? colors.accent : plainText,
      attributes: active ? TextAttributes.BOLD : TextAttributes.DIM
    })
    .on('mousedown', () => Message.PickedSort({key}))
    .children(align === 'right' ? text.padStart(width) : text);
};

const sortRow = (h: H) => h.box.style({flexDirection: 'row', height: 1, marginTop: 1, flexShrink: 0});

const list = (h: H) =>
  h.scrollbox
    .style({flexGrow: 1, flexShrink: 1, minHeight: 3, scrollY: true, viewportCulling: true})
    .focused(true);

const sortHeader = (h: H, sort: SortKey, main: 'cpu' | 'memory') => {
  const cpu = (width: number) => sortCell(h, sort, 'cpu', 'CPU', width, 'right');
  const memory = (width: number) => sortCell(h, sort, 'memory', 'Memory', width, 'right');
  return sortRow(h).children(
    ...(main === 'cpu' ? [cpu(9), memory(10)] : [memory(9), cpu(10)]),
    h.box.style({width: 3}),
    sortCell(h, sort, 'pid', 'PID', 7, 'left'),
    sortCell(h, sort, 'name', 'Process', 12, 'left')
  );
};

const processTable = (h: H, sample: Sample, sort: SortKey, main: 'cpu' | 'memory') => [
  sortHeader(h, sort, main),
  list(h).children(
    ...(sample.processes.length === 0
      ? [line(h, [run('  measuring...', 'dim')])]
      : sortProcesses(sample.processes, sort).map(process =>
          processLine(h, process, main, sample.stage === 'final')
        ))
  )
];

const coresPerRow = (model: Model): number => (model.width >= TWO_COLUMN_WIDTH ? 2 : 1);

const coreLines = (h: H, model: Model, levels: Levels) => {
  const perRow = coresPerRow(model);
  const width = Math.max(10, Math.min(30, Math.floor(model.width / perRow) - 20));
  const cell = (index: number): ReadonlyArray<Run> => {
    const value = levels.cores[index];
    return value === undefined
      ? []
      : [
          run(`  ${`Core ${index + 1}`.padEnd(LABEL_WIDTH)}`),
          ...bar(cpuParts(value), width),
          run(percentText(value)),
          run('  ')
        ];
  };
  const rows = Math.ceil(levels.cores.length / perRow);
  return Array.from({length: rows}, (_, row) =>
    line(h, Array.from({length: perRow}, (_, column) => cell(row + column * rows)).flat())
  );
};

const overview = (h: H, props: Props, model: Model, sample: Sample, levels: Levels) =>
  h.scrollbox
    .style({flexGrow: 1, scrollY: true})
    .focused(true)
    .children(
      ...cpuSection(h, props, model, sample, levels, 1),
      ...memorySection(h, props, model, sample, levels),
      ...topList(h, sample, 'cpu'),
      ...topList(h, sample, 'memory'),
      ...dockerSection(h, model, sample, levels, 'of this Mac, blue in the memory bar')
    );

const cpuTab = (h: H, props: Props, model: Model, sample: Sample, levels: Levels) =>
  h.box
    .style({flexDirection: 'column', flexGrow: 1})
    .children(
      ...cpuSection(
        h,
        props,
        model,
        sample,
        levels,
        tallGraphHeight(model, Math.ceil(levels.cores.length / coresPerRow(model)))
      ),
      h.box.style({height: 1, flexShrink: 0}),
      ...coreLines(h, model, levels),
      ...processTable(h, sample, model.cpuSort, 'cpu')
    );

const memoryTab = (h: H, props: Props, model: Model, sample: Sample, levels: Levels) => {
  const width = chartWidth(model);
  const {memory, docker} = sample;
  const perColumn = refreshesPerColumn(props.interval);
  const columns = memoryColumns(model.readings, perColumn);
  return h.box
    .style({flexDirection: 'column', flexGrow: 1})
    .children(
      memoryHeading(h, sample),
      barLine(h, 'Used', breakdownParts(levels), width, memoryPercent(sample)),
      line(h, [
        label(''),
        run('█ ', 'good'),
        run(`app ${gigabytes(memory.app)}   `),
        run('█ ', 'wired'),
        run(`wired ${gigabytes(memory.wired)}   `),
        run('█ ', 'compressed'),
        run(`compressed ${gigabytes(memory.compressed)} GB`)
      ]),
      docker.state === 'running'
        ? barLine(
            h,
            'Docker',
            [{percent: levels.docker, tone: 'docker'}],
            width,
            percentText((100 * docker.held) / memory.total),
            `holds ${size(docker.held)}, containers use ${size(docker.used)}`
          )
        : null,
      pressureLine(h, sample),
      line(h, [label('Swap'), run(size(memory.swap))]),
      ...graphLines(
        h,
        columns.map(breakdownParts),
        width,
        tallGraphHeight(model, 0),
        spanText(columns.length, width, model.readings.length, props.interval, perColumn)
      ),
      ...processTable(h, sample, model.memorySort, 'memory')
    );
};

const containerLine = (h: H, container: Container, share: number, nameWidth: number) =>
  line(h, [
    run(`  ${size(container.memory).padStart(7)}  `),
    ...bar([{percent: share, tone: 'docker'}], SHARE_WIDTH),
    run(`${container.cpu === null ? '-' : `${container.cpu.toFixed(1)}%`}`.padStart(8), 'dim'),
    run(`   ${container.name.padEnd(nameWidth)}  `),
    run(container.status, container.status.includes('(unhealthy)') ? 'critical' : 'dim')
  ]);

const dockerTab = (h: H, _: Props, model: Model, sample: Sample, levels: Levels) => {
  const {state, containers} = sample.docker;
  const nameWidth = Math.max(NAME_HEADING_WIDTH, ...containers.map(({name}) => name.length));
  const sort = model.dockerSort;
  return h.box
    .style({flexDirection: 'column', flexGrow: 1})
    .children(
      ...dockerSection(h, model, sample, levels, 'of this Mac'),
      ...(state === 'running'
        ? [
            sortRow(h).children(
              sortCell(h, sort, 'memory', 'Memory', 9, 'right'),
              h.box.style({width: SHARE_WIDTH + 2}),
              sortCell(h, sort, 'cpu', 'CPU', 8, 'right'),
              h.box.style({width: 3}),
              sortCell(h, sort, 'name', 'Container', nameWidth + 2, 'left'),
              line(h, [run('Status', 'dim')])
            ),
            list(h).children(
              ...(containers.length === 0
                ? [line(h, [run('  No containers are running.', 'dim')])]
                : sortContainers(containers, sort).map(container =>
                    containerLine(h, container, levels.shares[container.name] ?? 0, nameWidth)
                  ))
            )
          ]
        : [])
    );
};

const screens = {Overview: overview, CPU: cpuTab, Memory: memoryTab, Docker: dockerTab};

/** The open tab, or the first one if Docker's tab has gone. */
const openTab = (model: Model): Tab => visibleTabs(model.sample)[model.tab] ?? 'Overview';

const tabBar = (h: H, model: Model) =>
  h.box.style({flexDirection: 'row', height: 1, flexShrink: 0}).children(
    ...visibleTabs(model.sample).map((name, tab) =>
      h.text
        .style({
          height: 1,
          selectable: false,
          marginRight: 1,
          fg: tab === model.tab ? colors.accent : plainText,
          attributes: tab === model.tab ? TextAttributes.BOLD | TextAttributes.INVERSE : TextAttributes.DIM
        })
        .on('mousedown', () => Message.PickedTab({tab}))
        .children(` ${tab + 1} ${name} `)
    )
  );

const status = (h: H, props: Props, model: Model, sample: Sample) =>
  line(h, [
    run(`${icons.host} ${sample.host}`, 'accent'),
    run(`  up ${sample.uptime}  |  ${sample.clock}  |  every ${props.interval}s  |  q quits`, 'dim'),
    run(model.lostFeed ? '  |  readings stopped, retrying' : '', 'critical')
  ]);

export const App = OpenTui.component({name: 'Gtop', props: Props, model: Model, message: Message}).make({
  init: $ => ({
    tab: 0,
    width: $.props.width,
    height: $.props.height,
    sample: null,
    lostFeed: false,
    readings: [],
    refreshes: 0,
    from: emptyLevels,
    to: emptyLevels,
    progress: 1,
    cpuSort: 'cpu' as const,
    memorySort: 'memory' as const,
    dockerSort: 'memory' as const
  }),
  update: {
    Sampled: ($, {sample, cores}) => {
      const {model, props} = $;
      return $.evolve({
        sample,
        lostFeed: false,
        // Glide from wherever the bars are now, even in the middle of a glide.
        from: blend(model.from, model.to, model.progress),
        to: levelsOf(sample, cores),
        progress: 0,
        refreshes: model.refreshes + 1,
        readings:
          sample.stage === 'final'
            ? remember(model.readings, readingOf(sample), refreshesPerColumn(props.interval))
            : model.readings
      });
    },
    LostFeed: $ => $.evolve({lostFeed: true}),
    Glided: ($, {progress}) => $.evolve({progress}),
    PickedTab: ($, {tab}) => (tab < visibleTabs($.model.sample).length ? $.evolve({tab}) : $),
    SteppedTab: ($, {step}) => {
      const count = visibleTabs($.model.sample).length;
      return $.evolve({tab: ($.model.tab + step + count) % count});
    },
    PickedSort: ($, {key}) => {
      const tab = openTab($.model);
      return $.evolve(
        tab === 'CPU' ? {cpuSort: key} : tab === 'Docker' ? {dockerSort: key} : {memorySort: key}
      );
    },
    Resized: ($, {width, height}) => $.evolve({width, height}),
    RequestedQuit: $ => $.run(OpenTuiCommand.quit())
  },
  subscriptions: ({model, props}) => [
    Subscription.make('feed', [props.script, props.interval], ([script, interval]) =>
      feed(script, interval).pipe(
        Stream.map(update => Message.Sampled(update)),
        Stream.catchCause(() => Stream.empty),
        Stream.concat(Stream.make(Message.LostFeed())),
        // The script should never stop by itself. If it does, start it again.
        Stream.repeat(Schedule.spaced(FEED_RETRY_DELAY))
      )
    ),
    // Runs only while bars are moving, so an idle screen draws nothing.
    model.progress < 1 &&
      Subscription.make('glide', model.refreshes, () =>
        Stream.range(1, GLIDE_FRAMES).pipe(
          Stream.tap(() => Effect.sleep(GLIDE_FRAME_MS)),
          Stream.map(frame => Message.Glided({progress: frame / GLIDE_FRAMES}))
        )
      ),
    OpenTuiSubscription.onResize(({width, height}) => Message.Resized({width, height})),
    OpenTuiSubscription.shortcuts([
      ...tabs.map((_, tab) => ({key: String(tab + 1), message: Message.PickedTab({tab})})),
      {key: 'tab', message: Message.SteppedTab({step: 1})},
      {key: 'right', message: Message.SteppedTab({step: 1})},
      {key: 'left', message: Message.SteppedTab({step: -1})},
      {key: 'q', message: Message.RequestedQuit()}
    ])
  ],
  head: () => [Head.title('gtop')],
  view: (h, model) => {
    const {sample} = model;
    const body = h.box.style({flexDirection: 'column', width: '100%', height: '100%'});
    if (sample === null) {
      return body.children(
        tabBar(h, model),
        model.lostFeed
          ? line(h, [run(' No readings. Run `gtop --json` to see why. q quits.', 'critical')])
          : null
      );
    }
    const levels = blend(model.from, model.to, model.progress);
    const draw = screens[openTab(model)];
    return body.children(
      tabBar(h, model),
      status(h, h.props, model, sample),
      draw(h, h.props, model, sample, levels)
    );
  }
});
