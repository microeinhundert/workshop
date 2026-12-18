import { assert, layer } from '@effect/vitest';
import { type FileTree, temporaryDirectory } from '@microeinhundert/test-kit';
import { Effect, Function, Option, type Schema } from 'effect';

import { configuredPolicies } from '#src/features/config/lib/policy-source.ts';
import { dispatchHook } from '#src/features/hook/lib/hook-dispatch.ts';
import { preToolUse } from '#src/features/testing/lib/hook-payloads.ts';
import { inProject } from '#tests/helpers/config-files.ts';
import { VALID_CATALOG } from '#tests/helpers/project-catalogs.ts';
import { sessionNotice } from '#tests/helpers/protected-project.ts';
import { SESSION_STATE_LAYER } from '#tests/helpers/session-state.ts';
import { STAND_IN_CONSTRUCTORS } from '#tests/helpers/stand-in-constructors.ts';

/**
 * A configuration whose catalog lists the repository as the project with the given name, with the given entries.
 */
const configFor = (project: string, policies: readonly Schema.Json[]): FileTree => {
  return {
    '.git/HEAD': 'ref: refs/heads/main\n',
    'harness.config.json': {
      policies,
      projects: {
        identity: {
          explicit: project,
        },
        source: {
          catalog: VALID_CATALOG,
        },
      },
    },
  };
};

/**
 * An entry of the stand-in that names the folder it works in, with the given id and scope fields.
 */
const workingFolder = (id: string, scope: { readonly [Key in string]: Schema.Json }) => {
  return {
    ...scope,
    id,
    use: 'working-folder',
  };
};

/**
 * What the Policies of the configuration in the repository at the given root give a Bash call when the session works in
 * the given folder: the context, or the denial.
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

layer(SESSION_STATE_LAYER)('Placed Policies by project kind', (it) => {
  it.effect('an entry whose projectKind is the kind of the repository’s project runs, working at the repository root', () => {
    return Effect.gen(function* () {
      const root = yield* temporaryDirectory({
        ...configFor('api', [
          workingFolder('lint', {
            projectKind: 'app',
          }),
          workingFolder('listed', {
            projectKind: ['tool', 'app'],
          }),
        ]),
        'web/package.json': '{}',
      });

      const answer = yield* answerIn(root, `${root}/web`);

      assert.include(answer, `works in ${root}`);
      assert.notInclude(answer, `${root}/web`);
    });
  });

  it.effect('an entry of another kind does not run in a repository of a project whose folder holds its marker', () => {
    return Effect.gen(function* () {
      const root = yield* temporaryDirectory({
        ...configFor('scripts', [
          workingFolder('lint', {
            projectKind: 'app',
          }),
        ]),
        'package.json': '{}',
      });

      const answer = yield* answerIn(root, root);

      assert.strictEqual(answer, 'nothing');
    });
  });

  it.effect('an entry with a projectKind does not run in a repository the catalog does not resolve', () => {
    return Effect.gen(function* () {
      const root = yield* temporaryDirectory({
        ...configFor('unknown', [
          workingFolder('lint', {
            projectKind: 'app',
          }),
        ]),
      });

      const answer = yield* answerIn(root, root);

      assert.strictEqual(answer, 'nothing');
    });
  });

  it.effect('a projectKind with a stack requires both: the kind and the marker', () => {
    return Effect.gen(function* () {
      const matching = yield* temporaryDirectory({
        ...configFor('api', [
          workingFolder('lint', {
            projectKind: 'app',
            stack: 'node',
          }),
        ]),
        'web/package.json': '{}',
      });

      const otherKind = yield* temporaryDirectory({
        ...configFor('scripts', [
          workingFolder('lint', {
            projectKind: 'app',
            stack: 'node',
          }),
        ]),
        'web/package.json': '{}',
      });

      const noMarker = yield* temporaryDirectory({
        ...configFor('api', [
          workingFolder('lint', {
            projectKind: 'app',
            whenFile: 'pnpm-lock.yaml',
          }),
        ]),
      });

      const answers = yield* Effect.all([answerIn(matching, `${matching}/web`), answerIn(otherKind, `${otherKind}/web`), answerIn(noMarker, noMarker)], {
        concurrency: 1,
      });

      assert.deepStrictEqual(answers, [`works in ${matching}/web`, 'nothing', 'nothing']);
    });
  });

  it.effect('a closed entry with a projectKind refuses when the catalog cannot be read, instead of letting the call through', () => {
    return Effect.gen(function* () {
      const root = yield* temporaryDirectory({
        '.git/HEAD': 'ref: refs/heads/main\n',
        'harness.config.json': {
          policies: [
            {
              ...workingFolder('lint', {
                projectKind: 'app',
              }),
              failMode: 'closed',
            },
          ],
          projects: {
            identity: {
              explicit: 'api',
            },
            source: {
              file: 'missing-catalog.json',
            },
          },
        },
      });

      const answer = yield* answerIn(root, root);

      assert.notStrictEqual(answer, 'nothing');
      assert.notInclude(answer, 'works in');
    });
  });

  it.effect('an entry naming a kind the inline catalog does not define is a named configuration error', () => {
    return Effect.gen(function* () {
      const root = yield* temporaryDirectory({
        ...configFor('api', [
          workingFolder('lint', {
            projectKind: ['app', 'cobol'],
          }),
        ]),
      });

      const answer = yield* noticeIn(root);

      assert.include(answer, 'the entry lint cannot run anywhere: its projectKind cobol is not a kind of the project catalog (app, tool)');
    });
  });
});
