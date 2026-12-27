import { Array } from 'effect';

import type { ReleaseConfigInput } from '#src/features/config/model/release-config.ts';
import { approveStep, attachStep, NPM_AND_BUILT, NPM_AND_ONLY_PERSON, NPM_AND_PERSON, NPM_PROMOTED, NPM_TRAIN, NPM_WITHOUT_PROD, PAGES_AND_BUILT, runStep, type ShownShared, type StoryStep } from '#tests/helpers/shared-release.ts';

/**
 * A step of a version's way to its release, with how many writes it takes.
 */
interface WrittenStep {
  readonly step: StoryStep;
  readonly writes: number;
}

/**
 * The way of a version whose release two targets share, and what the world shows of it at the end.
 */
export interface Story {
  readonly config: ReleaseConfigInput;
  readonly released: ShownShared;
  readonly steps: readonly WrittenStep[];
  readonly title: string;
  readonly version: string;
}

/**
 * What the world shows of 1.3.0 once it is out on npm and on GitHub, its GitHub Release with the given files.
 */
const releasedWith = (...files: readonly string[]): ShownShared => {
  return {
    deployments: ['files 1.3.0 in widgets/prod: success < in_progress < pending', 'package 1.3.0 in widgets/prod: inactive < success < in_progress < pending'],
    latest: 'widgets@1.3.0',
    npm: 'published',
    releases: [`widgets@1.3.0 published with ${Array.join(['acme-widgets-1.3.0.tgz', ...files], ', ')}`],
  };
};

/**
 * The stories, each to its end. The first run's writes are the staging, the tag, the draft, the npm tarball, an upload
 * per file of the workflow, and each target's Deployment with its `pending`.
 */
export const STORIES: readonly Story[] = [
  {
    config: NPM_AND_PERSON,
    released: releasedWith('schema.json', 'widgets-1.3.0.tar.gz'),
    steps: [
      {
        step: runStep('run-1'),
        writes: 9,
      },
      {
        step: approveStep,
        writes: 2,
      },
      {
        step: runStep('run-2'),
        writes: 2,
      },
      {
        step: attachStep,
        writes: 2,
      },
      {
        step: runStep('run-3'),
        writes: 3,
      },
    ],
    title: 'npm, approved before the person’s file',
    version: '1.3.0',
  },
  {
    config: NPM_AND_PERSON,
    released: releasedWith('schema.json', 'widgets-1.3.0.tar.gz'),
    steps: [
      {
        step: runStep('run-1'),
        writes: 9,
      },
      {
        step: attachStep,
        writes: 1,
      },
      {
        step: approveStep,
        writes: 2,
      },
      {
        step: runStep('run-2'),
        writes: 5,
      },
    ],
    title: 'npm, approved after the person’s file',
    version: '1.3.0',
  },
  {
    config: NPM_WITHOUT_PROD,
    released: {
      ...releasedWith('schema.json', 'widgets-1.3.0.tar.gz'),
      deployments: ['files 1.3.0 in widgets/stable: success < in_progress < pending', 'package 1.3.0 in widgets/stable: inactive < success < in_progress < pending'],
    },
    steps: [
      {
        step: runStep('run-1'),
        writes: 9,
      },
      {
        step: attachStep,
        writes: 1,
      },
      {
        step: approveStep,
        writes: 2,
      },
      {
        step: runStep('run-2'),
        writes: 5,
      },
    ],
    title: 'npm, whose lane under `latest` is not `prod`',
    version: '1.3.0',
  },
  {
    config: NPM_AND_BUILT,
    released: releasedWith('schema.json', 'widgets-1.3.0.tar.gz'),
    steps: [
      {
        step: runStep('run-1'),
        writes: 10,
      },
      {
        step: approveStep,
        writes: 2,
      },
      {
        step: runStep('run-2'),
        writes: 5,
      },
    ],
    title: 'npm, with files of the workflow alone',
    version: '1.3.0',
  },
  {
    config: NPM_AND_ONLY_PERSON,
    released: releasedWith('widgets-1.3.0.tar.gz'),
    steps: [
      {
        step: runStep('run-1'),
        writes: 8,
      },
      {
        step: attachStep,
        writes: 1,
      },
      {
        step: approveStep,
        writes: 2,
      },
      {
        step: runStep('run-2'),
        writes: 5,
      },
    ],
    title: 'npm, with a person’s file alone',
    version: '1.3.0',
  },
  {
    config: NPM_TRAIN,
    released: {
      deployments: ['files 1.4.0-beta.0 in widgets/beta: success < in_progress < pending', 'package 1.4.0-beta.0 in widgets/beta: inactive < success < in_progress < pending'],
      latest: null,
      npm: 'published',
      releases: ['widgets@1.4.0-beta.0 published with acme-widgets-1.4.0-beta.0.tgz, schema.json, widgets-1.4.0-beta.0.tar.gz'],
    },
    steps: [
      {
        step: runStep('run-1'),
        writes: 9,
      },
      {
        step: attachStep,
        writes: 1,
      },
      {
        step: approveStep,
        writes: 2,
      },
      {
        step: runStep('run-2'),
        writes: 5,
      },
    ],
    title: 'npm, in a prerelease train',
    version: '1.4.0-beta.0',
  },
  {
    config: NPM_PROMOTED,
    released: {
      ...releasedWith('schema.json', 'widgets-1.3.0.tar.gz'),
      deployments: [...releasedWith().deployments, 'package 1.3.0 in widgets/stable: success < in_progress'],
    },
    steps: [
      {
        step: runStep('run-1'),
        writes: 9,
      },
      {
        step: approveStep,
        writes: 2,
      },
      {
        step: runStep('run-2'),
        writes: 6,
      },
      {
        step: attachStep,
        writes: 2,
      },
      {
        step: runStep('run-3'),
        writes: 3,
      },
    ],
    title: 'npm, promoted into a lane without approval while its files wait',
    version: '1.3.0',
  },
  {
    config: PAGES_AND_BUILT,
    released: {
      deployments: ['files 1.3.0 in widgets/prod: inactive < success < in_progress', 'package 1.3.0 in widgets/prod: success < in_progress'],
      latest: 'widgets@1.3.0',
      npm: null,
      releases: ['widgets@1.3.0 published with acme-widgets-1.3.0-site.tar.gz, schema.json, widgets-1.3.0.tar.gz'],
    },
    steps: [
      {
        step: runStep('run-1'),
        writes: 12,
      },
    ],
    title: 'a Pages site',
    version: '1.3.0',
  },
];
