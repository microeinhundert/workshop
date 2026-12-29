import { Effect, FileSystem, Path } from 'effect';

import { WIDGETS_CONFIG, widgetsRepository } from '#tests/helpers/release-scenario.ts';

/**
 * A repository whose Project releases two npm targets in one run, `@acme/gadgets`
 * 2.0.0 and `@acme/widgets` 1.3.0: the path of its configuration file.
 */
export const twoTargetsRepository = Effect.fn('twoTargetsRepository')(function* () {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;

  const configFile = yield* widgetsRepository('1.3.0', {
    ...WIDGETS_CONFIG,
    targets: [
      {
        kind: 'npm',
        tag: 'gadgets@{version}',
        workspace: '@acme/gadgets',
      },
      {
        kind: 'npm',
        tag: 'widgets@{version}',
        workspace: '@acme/widgets',
      },
    ],
  });

  const gadgets = path.join(path.dirname(configFile), 'packages', 'gadgets');

  yield* fileSystem.makeDirectory(gadgets, {
    recursive: true,
  });
  yield* fileSystem.writeFileString(path.join(gadgets, 'package.json'), '{ "name": "@acme/gadgets", "repository": { "type": "git", "url": "git+https://github.com/acme/widgets.git" }, "version": "2.0.0" }');
  yield* fileSystem.writeFileString(path.join(gadgets, 'CHANGELOG.md'), '# @acme/gadgets\n\n## 2.0.0\n\n### Major Changes\n\n- 1a2b3c4: Gadgets fold flat.\n');

  return configFile;
});
