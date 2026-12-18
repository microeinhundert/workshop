import { assert, layer } from '@effect/vitest';
import { type FileTree, temporaryDirectory } from '@microeinhundert/test-kit';
import { Effect, Function, Option, type Schema } from 'effect';

import { configuredPolicies } from '#src/features/config/lib/policy-source.ts';
import { dispatchHook, dispatchUnreadHook } from '#src/features/hook/lib/hook-dispatch.ts';
import { preToolUse } from '#src/features/testing/lib/hook-payloads.ts';
import { inProject } from '#tests/helpers/config-files.ts';
import { sessionNotice } from '#tests/helpers/protected-project.ts';
import { SESSION_STATE_LAYER } from '#tests/helpers/session-state.ts';
import { STAND_IN_CONSTRUCTORS } from '#tests/helpers/stand-in-constructors.ts';

/**
 * A configuration with the given entries.
 */
const configWith = (policies: readonly Schema.Json[], extra: { readonly [Key in string]: Schema.Json } = {}): FileTree => {
  return {
    'harness.config.json': {
      ...extra,
      policies,
    },
  };
};

/**
 * An entry of the stand-in that names the folder it works in, with the given id and scope fields.
 */
const workingFolder = (id: string, scope: { readonly [Key in string]: Schema.Json } = {}) => {
  return {
    ...scope,
    id,
    use: 'working-folder',
  };
};

/**
 * What the Policies of the configuration in the repository at the given root give a Bash call when the session works
 * in the given folder: the context, or the denial.
 */
const answerIn = Effect.fnUntraced(function* (root: string, sessionFolder: string) {
  const list = yield* configuredPolicies(STAND_IN_CONSTRUCTORS, Option.none()).pipe(inProject(root));
  const verdict = yield* dispatchHook(list.policies, preToolUse('pnpm lint')).pipe(inProject(sessionFolder));

  return Option.getOrElse(Option.orElse(verdict.denial, Function.constant(verdict.context)), Function.constant('nothing'));
});

/**
 * What the Policies of the configuration in the repository at the given root say at a session start, where a
 * configuration that does not load names its error.
 */
const noticeIn = Effect.fnUntraced(function* (root: string) {
  const list = yield* configuredPolicies(STAND_IN_CONSTRUCTORS, Option.none()).pipe(inProject(root));

  return yield* sessionNotice(list).pipe(inProject(root));
});

layer(SESSION_STATE_LAYER)('Placed Policies', (it) => {
  it.effect('a scoped Policy runs from a subfolder with the scope’s root as the folder it works in', () => {
    return Effect.gen(function* () {
      const root = yield* temporaryDirectory({
        ...configWith([
          workingFolder('lint', {
            whenFile: 'pnpm-lock.yaml',
          }),
        ]),
        '.git/HEAD': 'ref: refs/heads/main\n',
        'apps/web/index.ts': '',
        'pnpm-lock.yaml': '',
      });

      const answer = yield* answerIn(root, `${root}/apps/web`);

      assert.strictEqual(answer, `works in ${root}`);
    });
  });

  it.effect('a session subfolder that holds the marker is the scoped Policy’s root', () => {
    return Effect.gen(function* () {
      const root = yield* temporaryDirectory({
        ...configWith([
          workingFolder('lint', {
            stack: 'node',
          }),
        ]),
        '.git/HEAD': 'ref: refs/heads/main\n',
        'web/package.json': '{}',
      });

      const answer = yield* answerIn(root, `${root}/web`);

      assert.strictEqual(answer, `works in ${root}/web`);
    });
  });

  it.effect('a scoped Policy whose marker no folder holds allows without running', () => {
    return Effect.gen(function* () {
      const root = yield* temporaryDirectory({
        ...configWith([
          workingFolder('lint', {
            whenFile: 'pnpm-lock.yaml',
          }),
        ]),
        '.git/HEAD': 'ref: refs/heads/main\n',
        Gemfile: '',
      });

      const answer = yield* answerIn(root, root);

      assert.strictEqual(answer, 'nothing');
    });
  });

  it.effect('a Policy without a scope works in the repository root, wherever the session works', () => {
    return Effect.gen(function* () {
      const root = yield* temporaryDirectory({
        ...configWith([workingFolder('everywhere')]),
        '.git/HEAD': 'ref: refs/heads/main\n',
        'web/package.json': '{}',
      });

      const answer = yield* answerIn(root, `${root}/web`);

      assert.strictEqual(answer, `works in ${root}`);
    });
  });

  it.effect('stacks the configuration declares replace the defaults', () => {
    return Effect.gen(function* () {
      const root = yield* temporaryDirectory({
        ...configWith(
          [
            workingFolder('deno', {
              stack: 'deno',
            }),
          ],
          {
            stacks: {
              deno: {
                detect: [
                  {
                    file: 'deno.json',
                  },
                ],
              },
            },
          },
        ),
        '.git/HEAD': 'ref: refs/heads/main\n',
        'tools/deno.json': '{}',
      });

      const answer = yield* answerIn(root, `${root}/tools/bin`);

      assert.strictEqual(answer, `works in ${root}/tools`);
    });
  });

  it.effect('an entry naming a stack the configuration does not have, or both a stack and a file, is a named configuration error', () => {
    return Effect.gen(function* () {
      const unknown = yield* temporaryDirectory(
        configWith([
          workingFolder('lint', {
            stack: 'node',
          }),
          workingFolder('build', {
            stack: 'cobol',
          }),
        ]),
      );

      const both = yield* temporaryDirectory(
        configWith([
          workingFolder('lint', {
            stack: 'node',
            whenFile: 'pnpm-lock.yaml',
          }),
        ]),
      );

      const unknownAnswer = yield* noticeIn(unknown);
      const bothAnswer = yield* noticeIn(both);

      assert.include(unknownAnswer, 'the entry build cannot run anywhere: its stack cobol is not a configured stack (ruby, node, kustomize)');
      assert.include(bothAnswer, 'the entry lint cannot run anywhere: it gives both `stack` and `whenFile`');
    });
  });

  it.effect('a closed scoped Policy stays closed when the dispatcher degrades, and an open one allows', () => {
    return Effect.gen(function* () {
      const root = yield* temporaryDirectory({
        ...configWith([
          {
            failMode: 'closed',
            id: 'lint',
            use: 'working-folder',
            whenFile: 'pnpm-lock.yaml',
          },
          workingFolder('format', {
            whenFile: 'pnpm-lock.yaml',
          }),
        ]),
        Gemfile: '',
      });

      const list = yield* configuredPolicies(STAND_IN_CONSTRUCTORS, Option.none()).pipe(inProject(root));
      const verdict = yield* dispatchUnreadHook(list.policies, 'PreToolUse', 'tool_input is missing');

      const denial = Option.getOrElse(verdict.denial, Function.constant(''));

      assert.include(denial, 'Policy lint fails closed');
      assert.notInclude(denial, 'format');
    });
  });

  it.effect('a Policy resolves the project of the repository it works in from the catalog file its configuration names', () => {
    return Effect.gen(function* () {
      const parent = yield* temporaryDirectory({
        'api/.git/HEAD': 'ref: refs/heads/main\n',
        'api/catalog/projects.json': {
          groups: {
            platform: {},
          },
          kinds: {
            tool: {
              stackless: true,
            },
          },
          projects: [
            {
              group: 'platform',
              kind: 'tool',
              name: 'api',
            },
          ],
        },
        'api/harness.config.json': {
          policies: [
            {
              id: 'project',
              use: 'project-notice',
            },
          ],
          projects: {
            identity: 'dirname',
            source: {
              file: 'catalog/projects.json',
            },
          },
        },
        'web/.git/HEAD': 'ref: refs/heads/main\n',
      });

      const listed = yield* answerIn(`${parent}/api`, `${parent}/api`);
      const unlisted = yield* answerIn(`${parent}/api`, `${parent}/web`);

      assert.deepStrictEqual([listed, unlisted], ['project api of platform', 'cannot resolve: NotListed']);
    });
  });
});
