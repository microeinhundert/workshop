import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { runBoundedProcess, WRITE_GRACE } from '@microeinhundert/effect-kit';
import { temporaryDirectory } from '@microeinhundert/test-kit';
import { Array, Duration, Effect, FileSystem, Path, pipe, Record, Schema, String } from 'effect';
import { ChildProcess } from 'effect/process';

/**
 * What Vitest reports of the stories of a workspace.
 */
const ReportSchema = Schema.fromJsonString(
  Schema.Struct({
    testResults: Schema.Array(
      Schema.Struct({
        assertionResults: Schema.Array(
          Schema.Struct({
            failureMessages: Schema.Array(Schema.String),
            title: Schema.String,
          }),
        ),
      }),
    ),
  }),
);

/**
 * Reads such a report.
 */
const decodeReport = Schema.decodeEffect(ReportSchema);

/**
 * How long the stories of the fixture may take, a hundred times what they do on an idle machine.
 */
const DEADLINE = Duration.minutes(3);

/**
 * The name of this system: only a Mac compares pictures.
 */
const systemName = runBoundedProcess(
  ChildProcess.make('uname', [], {
    forceKillAfter: WRITE_GRACE,
    stdin: 'ignore',
  }),
  Duration.seconds(10),
);

/**
 * Runs the stories of the fixture as its contributor does, and gives what each fails with.
 */
const failures = Effect.gen(function* () {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  const folder = yield* temporaryDirectory();
  const report = path.join(folder, 'report.json');

  // Where git ignores it, and the browser of the tests may write the picture that differs.
  const attachments = path.resolve(import.meta.dirname, '../../.vitest/faulty');

  const { stderr, stdout } = yield* runBoundedProcess(
    ChildProcess.make('npx', ['--no-install', 'vp', 'test', 'run', '--reporter=json', `--outputFile=${report}`, `--attachmentsDir=${attachments}`], {
      cwd: path.resolve(import.meta.dirname, '../fixtures/faulty'),
      env: {
        NODE_V8_COVERAGE: undefined,
        STORYBOOK_DISABLE_TELEMETRY: '1',
      },
      extendEnv: true,
      forceKillAfter: WRITE_GRACE,
      stdin: 'ignore',
    }),
    DEADLINE,
  );

  const isReported = yield* fileSystem.exists(report);

  assert.isTrue(isReported, `the run wrote no report:\n${stdout}\n${stderr}`);

  const text = yield* fileSystem.readFileString(report);
  const { testResults } = yield* decodeReport(text);

  return pipe(
    testResults,
    Array.flatMap(({ assertionResults }) => {
      return assertionResults;
    }),
    Record.fromIterableWith(({ failureMessages, title }) => {
      return [title, Array.join(failureMessages, '\n')];
    }),
  );
});

/**
 * The lines the shell's own failure of a story has, none where it passed.
 */
const faultsIn = (failure: string): readonly string[] => {
  return pipe(
    failure,
    String.split('\n'),
    Array.drop(1),
    Array.takeWhile((line) => {
      return !pipe(line, String.startsWith(': expected'));
    }),
  );
};

// A live clock, since a run is bounded by a real deadline.
layer(NodeServices.layer, {
  excludeTestServices: true,
})('The accessibility of the stories of a workspace', (it) => {
  it.effect(
    'is looked into for all of them, without a line of the workspace’s own',
    () => {
      return Effect.gen(function* () {
        const { 'Redrawn And Renamed': redrawn = '', Refused: refused = '', Renamed: renamed = '', Small: small = '', Stopped: stopped = '', 'Turned And Renamed': both = '', ...others } = yield* failures;
        const { stdout: system } = yield* systemName;

        assert.deepStrictEqual(Record.map(others, faultsIn), {
          Answered: [],
          Bare: ['"Bare" does not show that it has the focus (0 pixels change)', 'in forced colours, "Bare" does not show that it has the focus (0 pixels change)'],
          Caught: ['the focus never leaves the story'],
          Faded: ['color-contrast is broken at .fades with higher contrast: Elements must meet minimum color contrast ratio thresholds'],
          Idle: ['color-contrast is no longer undecided at .over-light: take the answer out of the story'],
          'Looked Into': [],
          None: [],
          Repeated: ['"Saved" is read out more than once, with nothing done in between'],
          Shadowed: ['in forced colours, "Shadowed" does not show that it has the focus (0 pixels change)'],
          Told: [],
          'Told Again': [],
          Turned: ['"Second" has the focus after "First" and stands before it in the window'],
          Undecided: [
            'color-contrast is undecided at .over-light: Elements must meet minimum color contrast ratio thresholds',
            'color-contrast is undecided at .over-light with higher contrast: Elements must meet minimum color contrast ratio thresholds',
            'color-contrast is undecided at .over-light with reduced motion: Elements must meet minimum color contrast ratio thresholds',
            'color-contrast is undecided at .over-light on a dark system: Elements must meet minimum color contrast ratio thresholds',
          ],
          Unlit: ['color-contrast is broken at .follows on a dark system: Elements must meet minimum color contrast ratio thresholds'],
        });
        assert.include(small, 'target-size');
        assert.include(stopped, 'In the step "the next one says it, too": ');
        assert.include(refused, 'In the step "a button is looked for by a name CSS cannot read": ');
        assert.include(renamed, 'mismatched');
        // So does one whose picture has changed, where pictures are compared.
        assert.include(redrawn, 'mismatched');
        assert.strictEqual(pipe(redrawn, String.includes('Screenshot')), String.startsWith(system, 'Darwin'));
        // One run tells both: what is wrong with the story, and that what is kept of it has changed.
        assert.include(both, '"Second" has the focus after "First" and stands before it in the window');
        assert.include(both, 'what a screen reader is given of the story differs from what is kept in tests/accessibility/faulty-fault--turned-and-renamed.txt');
      });
    },
    {
      // Longer than the run may take, so that its own limit is the one that speaks.
      timeout: Duration.toMillis(Duration.sum(DEADLINE, Duration.times(WRITE_GRACE, 2))),
    },
  );
});
