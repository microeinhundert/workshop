import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { CheckIdSchema } from '@microeinhundert/workspace-checks';
import { runCheck, temporaryRepository } from '@microeinhundert/workspace-checks/testing';
import { Array, Effect } from 'effect';

import { PUBLISHED_REPOSITORY_CONSTRUCTOR } from '#src/features/workspace/lib/published-repository-constructor.ts';
import { builtCheck } from '#tests/helpers/built-check.ts';

/**
 * The repository URL of the fixtures' root.
 */
const URL = 'git+https://github.com/demo/demo.git';

/**
 * A root package.json that declares the URL.
 */
const ROOT = {
  name: 'root',
  repository: {
    type: 'git',
    url: URL,
  },
  workspaces: ['packages/*'],
};

/**
 * The fix every package finding carries.
 */
const FIX = `Declare \`repository\` in the package.json as an object with \`type\` \`git\`, \`url\` \`${URL}\` (the root package.json's) and \`directory\` the package folder.`;

/**
 * The violations of the Check over a temporary repository holding the files.
 */
const violations = Effect.fnUntraced(function* (files: Parameters<typeof temporaryRepository>[0]) {
  const root = yield* temporaryRepository(files);
  const check = yield* builtCheck(PUBLISHED_REPOSITORY_CONSTRUCTOR);
  const run = yield* runCheck(check, root);

  return run.newViolations;
});

layer(NodeServices.layer)('Published repository', (it) => {
  it.effect('passes a published package that declares the root url and its own folder, and a private one without', () => {
    return Effect.gen(function* () {
      const found = yield* violations({
        'package.json': ROOT,
        'packages/closed/package.json': {
          name: '@demo/closed',
          private: true,
        },
        'packages/open/package.json': {
          name: '@demo/open',
          repository: {
            directory: 'packages/open',
            type: 'git',
            url: URL,
          },
        },
      });

      assert.deepStrictEqual(found, []);
    });
  });

  it.effect('reports a published package without `repository`, and one that declares a string', () => {
    return Effect.gen(function* () {
      const found = yield* violations({
        'package.json': ROOT,
        'packages/none/package.json': {
          name: '@demo/none',
        },
        'packages/text/package.json': {
          name: '@demo/text',
          repository: URL,
        },
      });

      assert.deepStrictEqual(found, [
        {
          entry: CheckIdSchema.make('published-repository'),
          fix: FIX,
          message: 'The published package packages/none declares no `repository`.',
          subject: 'packages/none',
        },
        {
          entry: CheckIdSchema.make('published-repository'),
          fix: FIX,
          message: 'The `repository` of packages/text/package.json is a string, not an object with `type`, `url` and `directory`.',
          subject: 'packages/text',
        },
      ]);
    });
  });

  it.effect("reports a url other than the root's, a directory other than the folder and a type other than git, one finding each", () => {
    return Effect.gen(function* () {
      const found = yield* violations({
        'package.json': ROOT,
        'packages/bare/package.json': {
          name: '@demo/bare',
          repository: {
            type: 'git',
            url: URL,
          },
        },
        'packages/wrong/package.json': {
          name: '@demo/wrong',
          repository: {
            directory: 'elsewhere',
            type: 'svn',
            url: 'https://example.com/x.git',
          },
        },
      });

      assert.deepStrictEqual(
        Array.map(found, ({ message, subject }) => {
          return [subject, message];
        }),
        [
          ['packages/bare', 'The `repository.directory` of packages/bare/package.json is missing, not `packages/bare`.'],
          ['packages/wrong', 'The `repository.type` of packages/wrong/package.json is `svn`, not `git`.'],
          ['packages/wrong', `The \`repository.url\` of packages/wrong/package.json is \`https://example.com/x.git\`, not the root's \`${URL}\`.`],
          ['packages/wrong', 'The `repository.directory` of packages/wrong/package.json is `elsewhere`, not `packages/wrong`.'],
        ],
      );
    });
  });

  it.effect('takes the url of a root that declares `repository` as a string', () => {
    return Effect.gen(function* () {
      const found = yield* violations({
        'package.json': {
          ...ROOT,
          repository: URL,
        },
        'packages/open/package.json': {
          name: '@demo/open',
          repository: {
            directory: 'packages/open',
            type: 'git',
            url: URL,
          },
        },
      });

      assert.deepStrictEqual(found, []);
    });
  });

  it.effect('reports a root without a repository URL once and checks no package', () => {
    return Effect.gen(function* () {
      const found = yield* violations({
        'package.json': {
          name: 'root',
          workspaces: ['packages/*'],
        },
        'packages/none/package.json': {
          name: '@demo/none',
        },
      });

      assert.deepStrictEqual(found, [
        {
          entry: CheckIdSchema.make('published-repository'),
          fix: 'Declare `repository` in the root package.json as an object with `type` `git` and the repository URL as `url`.',
          message: 'The root package.json declares no repository URL in `repository`, so the published packages have none to match.',
          subject: 'package.json',
        },
      ]);
    });
  });
});
