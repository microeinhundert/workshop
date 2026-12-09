import { assert, describe, it } from '@effect/vitest';
import { Effect } from 'effect';

import { type ManualInputs, manualRunEvent, manualRunProblems } from '#src/features/plan/model/manual-run.ts';
import { type ReleaseEvent, ReleaseEventSchema } from '#src/features/plan/model/release-event.ts';

/**
 * A row of the problems table: a manual run's inputs and the problems they make.
 */
interface ProblemRow {
  readonly inputs: ManualInputs;
  readonly problems: readonly string[];
  readonly title: string;
}

/**
 * A row of the event table: a manual run's inputs and the event they make on `main`.
 */
interface EventRow {
  readonly event: ReleaseEvent;
  readonly inputs: ManualInputs;
  readonly title: string;
}

describe('Manual run inputs', () => {
  it.each<ProblemRow>([
    {
      inputs: {},
      problems: [],
      title: 'takes no inputs',
    },
    {
      inputs: {
        lane: 'next',
        target: '@acme/widgets',
        version: '1.2.0',
      },
      problems: [],
      title: 'takes a target, a version and a lane the target carries',
    },
    {
      inputs: {
        dryRun: true,
      },
      problems: [],
      title: 'takes a dry run alone',
    },
    {
      inputs: {
        version: '1.2.0',
      },
      problems: ['`target`, `version` and `lane` go together, naming the version to deploy into the lane: `target` and `lane` are missing.'],
      title: 'refuses a version without its target and lane',
    },
    {
      inputs: {
        target: '@acme/widgets',
        version: '1.2.0',
      },
      problems: ['`target`, `version` and `lane` go together, naming the version to deploy into the lane: `lane` is missing.'],
      title: 'refuses a target and version without a lane',
    },
    {
      inputs: {
        lane: 'prod',
        reject: {
          version: '1.2.0',
          workspace: '@acme/widgets',
        },
        target: '@acme/widgets',
        version: '1.1.0',
      },
      problems: ['`reject` stands alone: run it without `target`, `version`, `lane` and `dry-run`.'],
      title: 'refuses a rejection beside a deploy',
    },
    {
      inputs: {
        dryRun: true,
        reject: {
          version: '1.2.0',
          workspace: '@acme/widgets',
        },
      },
      problems: ['`reject` stands alone: run it without `target`, `version`, `lane` and `dry-run`.'],
      title: 'refuses a rejection in a dry run, which records nothing',
    },
  ])('$title', ({ inputs, problems }) => {
    assert.deepStrictEqual(manualRunProblems(inputs), problems);
  });

  it.effect.each<EventRow>([
    {
      event: ReleaseEventSchema.cases.dispatch.make({
        branch: 'main',
      }),
      inputs: {},
      title: 'makes a manual run with no inputs',
    },
    {
      event: ReleaseEventSchema.cases.dispatch.make({
        branch: 'main',
        deploy: {
          lane: 'next',
          version: {
            version: '1.2.0',
            workspace: '@acme/widgets',
          },
        },
        dryRun: true,
      }),
      inputs: {
        dryRun: true,
        lane: 'next',
        target: '@acme/widgets',
        version: '1.2.0',
      },
      title: "makes a deploy of a target's version into a lane, in a dry run",
    },
    {
      event: ReleaseEventSchema.cases.dispatch.make({
        branch: 'main',
        reject: {
          version: '1.2.0',
          workspace: '@acme/widgets',
        },
      }),
      inputs: {
        reject: {
          version: '1.2.0',
          workspace: '@acme/widgets',
        },
      },
      title: 'makes a rejection',
    },
  ])('$title', ({ event, inputs }) => {
    return Effect.sync(() => {
      assert.deepStrictEqual(manualRunEvent('main', inputs), event);
    });
  });
});
