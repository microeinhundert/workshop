import { assert, describe, it } from '@effect/vitest';
import { Array, Effect } from 'effect';

import { filledNameProblems } from '#src/features/config/model/filled-name-problems.ts';
import type { ReleaseConfigInput } from '#src/features/config/model/release-config.ts';
import { NPM_TARGET, OPEN_LANES, PAGES_TARGET } from '#tests/helpers/files-targets.ts';
import { decodedConfig, VALID_CONFIG } from '#tests/helpers/release-config-files.ts';

/**
 * A target of a configuration, as it is written.
 */
type TargetInput = ReleaseConfigInput['targets'][number];

/**
 * A `files` target of `@acme/widgets` that attaches one file under each given name.
 */
const attaching = (...names: readonly string[]): TargetInput => {
  return {
    files: Array.map(names, (name) => {
      return {
        file: 'dist/widgets',
        name,
      };
    }),
    kind: 'files',
    workspace: '@acme/widgets',
  };
};

/**
 * A row of the table: the targets, the version filled in and the problems found.
 */
interface FilledRow {
  readonly problems: readonly string[];
  readonly targets: ReleaseConfigInput['targets'];
  readonly title: string;
  readonly version: string;
}

describe('Filled-in names of release files', () => {
  it.effect.each<FilledRow>([
    {
      problems: [],
      targets: [attaching('a-1.2.0.json', 'a-{version}.json')],
      title: 'takes two names that meet at another version only',
      version: '1.3.0',
    },
    {
      problems: ['`targets[0].files[1].name` is `a-1.2.0.json`, the name of `targets[0].files[0]`: a release holds one asset of a name; rename one'],
      targets: [attaching('a-1.2.0.json', 'a-{version}.json')],
      title: 'refuses two files whose names meet at the version',
      version: '1.2.0',
    },
    {
      problems: ['`targets[0].files[1].name` is `a-1.2.0-rc.1.json`, which differs only in upper and lower case from `a-1.2.0-RC.1.json`, the name of `targets[0].files[0]`: macOS and Windows take the two for one file; rename one'],
      targets: [attaching('a-1.2.0-RC.1.json', 'a-{version}.json')],
      title: 'refuses two files whose names differ only in upper and lower case at the version',
      version: '1.2.0-rc.1',
    },
    {
      problems: [
        '`targets[1].files[0].name` is `acme-widgets-1.2.0-RC.1.tgz`, which differs only in upper and lower case from `acme-widgets-1.2.0-rc.1.tgz`, the name the workspace’s npm tarball is attached under: macOS and Windows take the two for one file; rename the file',
      ],
      targets: [NPM_TARGET, attaching('acme-widgets-1.2.0-RC.1.tgz')],
      title: 'refuses a file that takes the npm tarball’s name in another case at the version',
      version: '1.2.0-rc.1',
    },
    {
      problems: ['`targets[1].files[0].name` is `acme-widgets-1.2.0.tgz`, the name the workspace’s npm tarball is attached under: a release holds one asset of a name; rename the file'],
      targets: [NPM_TARGET, attaching('acme-widgets-1.2.0.tgz')],
      title: 'refuses a file that takes the npm tarball’s name at the version',
      version: '1.2.0',
    },
    {
      problems: ['`targets[1].files[0].name` is `acme-widgets-1.2.0-site.tar.gz`, the name the workspace’s site build is attached under: a release holds one asset of a name; rename the file'],
      targets: [PAGES_TARGET, attaching('acme-widgets-1.2.0-site.tar.gz')],
      title: 'refuses a file that takes the site build’s name at the version',
      version: '1.2.0',
    },
    {
      problems: ['`targets[0].files[0].pack` names several entries called `1.2.0`, and each lies at the archive’s top level under its own name: rename one, or pack a folder that holds them all'],
      targets: [
        {
          files: [
            {
              name: 'widgets.tar.gz',
              pack: ['docs/1.2.0', 'dist/{version}'],
            },
          ],
          kind: 'files',
          workspace: '@acme/widgets',
        },
      ],
      title: 'refuses an archive of which two entries have one name at the version',
      version: '1.2.0',
    },
    {
      problems: ['`targets[0].files[0].name` is `a-1.2.0+build.json`, which GitHub changes on upload, so the file would never count as attached: release a version without build metadata (`+…`), or take `{version}` out of the name'],
      targets: [attaching('a-{version}.json', 'b.json')],
      title: 'refuses a name GitHub changes, as the build metadata of a version makes it',
      version: '1.2.0+build',
    },
    {
      problems: [],
      targets: [
        attaching('b.json'),
        {
          ...attaching('a-1.2.0.json', 'a-{version}.json'),
          workspace: '@acme/gadgets',
        },
      ],
      title: 'checks no file of another workspace',
      version: '1.2.0',
    },
  ])('$title', ({ problems, targets, version }) => {
    return Effect.gen(function* () {
      const config = yield* decodedConfig({
        ...VALID_CONFIG,
        lanes: OPEN_LANES,
        targets,
      });

      const found = filledNameProblems(config, {
        version,
        workspace: '@acme/widgets',
      });

      assert.deepStrictEqual(found, problems);
    });
  });
});
