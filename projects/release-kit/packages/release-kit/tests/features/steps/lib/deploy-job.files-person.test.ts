import { assert, layer } from '@effect/vitest';
import { Array, Effect, Exit, Ref } from 'effect';

import type { ReleaseConfigInput } from '#src/features/config/model/release-config.ts';
import { attach, handmadeProject, startedRuns, waitingProject } from '#tests/helpers/attach-scenario.ts';
import { checkoutNext, descriptionsOf, shownFiles, writesDuring } from '#tests/helpers/files-run.ts';
import { HANDMADE_ARCHIVE, ONLY_PERSON_CONFIG, PERSON_CONFIG, releasing, waitingFiles } from '#tests/helpers/person-files.ts';
import { cutOffAfter, summaryOf, uncut, workflowRun } from '#tests/helpers/release-scenario.ts';
import { SCENARIO_SERVICES } from '#tests/helpers/workflow-jobs.ts';

/**
 * `@acme/widgets` with a file of each builder: a schema by the build
 * job, a manual by a runner of its own and the archive by a person.
 */
const EVERY_BUILDER_CONFIG = releasing(
  {
    file: 'schema.json',
    name: 'schema.json',
  },
  {
    builder: {
      runsOn: 'macos-26',
    },
    buildScript: 'manual',
    file: 'dist/manual.pdf',
    name: 'manual.pdf',
  },
  HANDMADE_ARCHIVE,
);

/**
 * A Project whose first run leaves a version waiting: the files
 * the workflow attaches, and how many writes that run takes.
 */
interface WaitingRow {
  readonly attached: readonly string[];
  readonly config: ReleaseConfigInput;
  readonly title: string;
  readonly writes: number;
}

/**
 * The Projects a version of which waits for the archive. A run's writes are the tag,
 * the draft, an upload per file of the workflow, the Deployment and its `pending`.
 */
const WAITING_ROWS: readonly WaitingRow[] = [
  {
    attached: ['schema.json'],
    config: PERSON_CONFIG,
    title: 'a file of the workflow and one of a person',
    writes: 5,
  },
  {
    attached: [],
    config: ONLY_PERSON_CONFIG,
    title: 'only a file of a person',
    writes: 4,
  },
  {
    attached: ['schema.json', 'manual.pdf'],
    config: EVERY_BUILDER_CONFIG,
    title: 'a file of the build job, one of a runner and one of a person',
    writes: 6,
  },
];

layer(SCENARIO_SERVICES)('Release of files a person builds', (it) => {
  it.effect.each<WaitingRow>(WAITING_ROWS)('leaves the draft waiting and ends green: $title', ({ attached, config, writes }) => {
    return Effect.gen(function* () {
      const { configFile, world } = yield* handmadeProject(config);

      const made = yield* writesDuring(world, Effect.flatten(workflowRun(world, configFile, 'run-1')));

      const shown = yield* shownFiles(world);
      const descriptions = yield* descriptionsOf(world);
      const summary = yield* summaryOf(world, 'run-1');
      assert.strictEqual(made, writes);
      assert.deepStrictEqual(shown, waitingFiles(...attached));
      assert.deepStrictEqual(descriptions, ['Waiting for 1 file: widgets-1.3.0.tar.gz.']);
      assert.include(
        summary,
        `- @acme/widgets 1.3.0 waits for 1 file: widgets-1.3.0.tar.gz. In a checkout of widgets@1.3.0, attach with \`npx release-kit attach @acme/widgets@1.3.0 --config ${configFile}\`, or give the version up with a manual run of the release workflow whose \`reject\` input is \`@acme/widgets@1.3.0\`.`,
      );
    });
  });

  it.effect.each<WaitingRow>(WAITING_ROWS)('publishes the version once the file is attached: $title', ({ attached, config }) => {
    return Effect.gen(function* () {
      const { configFile, world } = yield* waitingProject(config);

      yield* attach({
        configFile,
        world,
      });

      const runs = yield* startedRuns(world, configFile);

      const shown = yield* shownFiles(world);
      const summary = yield* summaryOf(world, 'run-started-0');
      assert.deepStrictEqual(Array.map(runs, Exit.isSuccess), [true]);
      assert.deepStrictEqual(shown, {
        deployments: ['1.3.0: success < in_progress < pending'],
        latest: 'widgets@1.3.0',
        releases: {
          'widgets@1.3.0': `published with ${Array.join([...attached, 'widgets-1.3.0.tar.gz'], ', ')}`,
        },
      });
      assert.include(summary, 'widgets-1.3.0.tar.gz: 1 KiB, no digest recorded, built by a person, uploaded by github-actions[bot]');
      assert.notInclude(summary, 'schema.json: 1 KiB, no digest recorded, built by a person');
    });
  });

  it.effect.each<
    WaitingRow & {
      readonly write: number;
    }
  >(
    Array.flatMap(WAITING_ROWS, (row) => {
      return Array.map(Array.range(1, row.writes), (write) => {
        return {
          attached: row.attached,
          config: row.config,
          title: row.title,
          write,
          writes: row.writes,
        };
      });
    }),
  )('waits all the same where the run is cut off after write $write and run again: $title', ({ attached, config, write }) => {
    return Effect.gen(function* () {
      const { configFile, world } = yield* handmadeProject(config);
      yield* cutOffAfter(world, write);
      const cut = yield* workflowRun(world, configFile, 'run-1');
      yield* uncut(world);

      const again = yield* workflowRun(world, configFile, 'run-1');

      const shown = yield* shownFiles(world);
      assert.deepStrictEqual([Exit.hasInterrupts(cut), Exit.isSuccess(again)], [true, true]);
      assert.deepStrictEqual(shown, waitingFiles(...attached));
    });
  });

  it.effect.each<{
    readonly config: ReleaseConfigInput;
    readonly scripts: readonly string[];
    readonly title: string;
  }>([
    {
      config: ONLY_PERSON_CONFIG,
      scripts: [],
      title: 'builds nothing for a version whose files are all a person’s',
    },
    {
      config: EVERY_BUILDER_CONFIG,
      scripts: ['widgets: manual'],
      title: 'builds a file of a runner once, and none of a person’s',
    },
  ])('$title', ({ config, scripts }) => {
    return Effect.gen(function* () {
      const { world } = yield* waitingProject(config);

      const { scriptRuns } = yield* Ref.get(world.state);

      assert.deepStrictEqual(scriptRuns, scripts);
    });
  });

  it.effect('writes nothing in a later run that finds the version still waiting', () => {
    return Effect.gen(function* () {
      const { configFile, world } = yield* waitingProject();

      const writes = yield* writesDuring(world, Effect.flatten(workflowRun(world, configFile, 'run-2')));

      const shown = yield* shownFiles(world);
      assert.strictEqual(writes, 0);
      assert.deepStrictEqual(shown, waitingFiles('schema.json'));
    });
  });

  it.effect('goes on with a later version while an earlier one waits, naming the command for each', () => {
    return Effect.gen(function* () {
      const { configFile, world } = yield* waitingProject();
      yield* checkoutNext(world, configFile);

      const exit = yield* workflowRun(world, configFile, 'run-2');

      const shown = yield* shownFiles(world);
      const summary = yield* summaryOf(world, 'run-2');
      assert.isTrue(Exit.isSuccess(exit));
      assert.deepStrictEqual(shown.deployments, ['1.3.0: pending', '1.4.0: pending']);
      assert.include(summary, `release-kit attach @acme/widgets@1.3.0 --config ${configFile}`);
      assert.include(summary, `release-kit attach @acme/widgets@1.4.0 --config ${configFile}`);
    });
  });
});
