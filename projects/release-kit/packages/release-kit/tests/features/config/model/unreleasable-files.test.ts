import { assert, describe, it } from '@effect/vitest';
import { Effect, Struct } from 'effect';

import type { ReleaseConfigInput } from '#src/features/config/model/release-config.ts';
import { unreleasableProblems } from '#src/features/config/model/unreleasable-files.ts';
import { FILES_TARGET, NPM_TARGET, OPEN_LANES, PAGES_TARGET } from '#tests/helpers/files-targets.ts';
import { decodedConfig, VALID_CONFIG } from '#tests/helpers/release-config-files.ts';

/**
 * A row of the table: a configuration's targets and what this version of release-kit cannot release of them.
 */
interface UnreleasableRow {
  readonly problems: readonly string[];
  readonly targets: ReleaseConfigInput['targets'];
  readonly title: string;
}

describe('Files this version cannot release', () => {
  it.effect.each<UnreleasableRow>([
    {
      problems: ['`targets[0].files[1].builder` is `person`, which this version of release-kit checks but cannot wait for yet: let the workflow build the file, or attach it by hand to a release release-kit does not make'],
      targets: [
        {
          files: [
            {
              file: 'schema.json',
              name: 'schema.json',
            },
            {
              builder: 'person',
              file: 'dist/manual.pdf',
              name: 'manual.pdf',
            },
          ],
          kind: 'files',
          workspace: '@acme/widgets',
        },
      ],
      title: 'refuses a file a person builds',
    },
    {
      problems: ['`targets[0].files[0].builder` names a runner of its own (`runsOn`), which this version of release-kit checks but cannot build on yet: leave `builder` out, so that the workflow’s build job builds the file'],
      targets: [
        {
          files: [
            {
              builder: {
                runsOn: 'macos-26',
              },
              buildScript: 'compile',
              file: 'dist/widgets',
              name: 'widgets',
            },
          ],
          kind: 'files',
          workspace: '@acme/widgets',
        },
      ],
      title: 'refuses a file built on a runner of its own',
    },
    {
      problems: ['`targets[1]` adds files to the release `targets[0]` makes of the same workspace, which this version of release-kit checks but cannot do yet: ship the files from a workspace of their own'],
      targets: [NPM_TARGET, FILES_TARGET],
      title: 'refuses files beside an npm target of their workspace',
    },
    {
      problems: ['`targets[0]` adds files to the release `targets[1]` makes of the same workspace, which this version of release-kit checks but cannot do yet: ship the files from a workspace of their own'],
      targets: [FILES_TARGET, PAGES_TARGET],
      title: 'refuses files beside a Pages target of their workspace',
    },
    {
      problems: [],
      targets: [
        FILES_TARGET,
        {
          kind: 'npm',
          workspace: '@acme/gadgets',
        },
      ],
      title: 'takes files the workflow builds beside an npm target of another workspace',
    },
  ])('$title', ({ problems, targets }) => {
    return Effect.gen(function* () {
      const config = yield* decodedConfig(
        Struct.assign(VALID_CONFIG, {
          lanes: OPEN_LANES,
          targets,
        }),
      );

      assert.deepStrictEqual(unreleasableProblems(config), problems);
    });
  });
});
