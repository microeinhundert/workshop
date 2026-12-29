import { assert, layer } from '@effect/vitest';
import { temporaryDirectory } from '@microeinhundert/test-kit';
import { Effect, Function, Option, type Schema, Struct } from 'effect';

import { configuredPolicies } from '#src/features/config/lib/policy-source.ts';
import { dispatchHook } from '#src/features/hook/lib/hook-dispatch.ts';
import { type HookInput, HookInputSchema } from '#src/features/hook/model/claude-code/hook-input-codec.ts';
import { inProject } from '#tests/helpers/config-files.ts';
import { bashIn, editIn } from '#tests/helpers/protected-project.ts';
import { SESSION_STATE_LAYER } from '#tests/helpers/session-state.ts';
import { STAND_IN_CONSTRUCTORS } from '#tests/helpers/stand-in-constructors.ts';

/**
 * The entries the cases configure: a stand-in that names the folder
 * it works in, once for the node stack and once for the ruby stack.
 */
const STACK_ENTRIES: readonly Schema.Json[] = [
  {
    id: 'node',
    stack: 'node',
    use: 'working-folder',
  },
  {
    id: 'ruby',
    stack: 'ruby',
    use: 'working-folder',
  },
];

/**
 * A monorepo whose root holds no stack marker, with two Node packages (`web/`, `admin/`), a Ruby application (`api/`)
 * and a folder of no stack (`docs/`), configured with {@link STACK_ENTRIES}; its root.
 */
const monorepo = temporaryDirectory({
  '.git/HEAD': 'ref: refs/heads/main\n',
  'admin/package.json': '{}',
  'api/Gemfile': '',
  'docs/guide.md': '',
  'harness.config.json': {
    policies: STACK_ENTRIES,
  },
  'web/package.json': '{}',
  'web/src/app.ts': '',
});

/**
 * What the Policies of the configuration in the repository at the given root give a call when the session works in
 * the given folder: the context, or the denial, else `nothing`.
 */
const answerTo = Effect.fnUntraced(function* (root: string, sessionFolder: string, call: HookInput) {
  const list = yield* configuredPolicies(STAND_IN_CONSTRUCTORS, Option.none()).pipe(inProject(root));
  const verdict = yield* dispatchHook(list.policies, call).pipe(inProject(sessionFolder));

  return Option.getOrElse(Option.orElse(verdict.denial, Function.constant(verdict.context)), Function.constant('nothing'));
});

/**
 * A `PostToolUseFailure` call of `Write` on the given file, from the given folder.
 */
const failedWriteIn = (cwd: string, file: string) => {
  return HookInputSchema.cases.PostToolUseFailure.make({
    ...Struct.omit(editIn(cwd, 'Write', file), ['_tag', 'toolResponse']),
    error: 'File has not been read yet.',
    isInterrupt: Option.none(),
  });
};

layer(SESSION_STATE_LAYER)('Placed Policies by the files a call touches', (it) => {
  it.effect('an edit places a scoped Policy at the stack folder above the edited file, the session at a root of no stack', () => {
    return Effect.gen(function* () {
      const root = yield* monorepo;

      const web = yield* answerTo(root, root, editIn(root, 'Write', 'web/src/app.ts'));
      const api = yield* answerTo(root, root, editIn(`${root}/api`, 'Write', 'app/models/user.rb'));

      assert.deepStrictEqual([web, api], [`works in ${root}/web`, `works in ${root}/api`]);
    });
  });

  it.effect('an edit that failed places a scoped Policy at the stack folder above the file it was to change', () => {
    return Effect.gen(function* () {
      const root = yield* monorepo;

      const answer = yield* answerTo(root, root, failedWriteIn(root, 'web/src/app.ts'));

      assert.strictEqual(answer, `works in ${root}/web`);
    });
  });

  it.effect('a Bash write places a scoped Policy at the stack folder above the file it writes', () => {
    return Effect.gen(function* () {
      const root = yield* monorepo;

      const answer = yield* answerTo(root, root, bashIn(root, 'echo "export {}" > web/src/app.ts'));

      assert.strictEqual(answer, `works in ${root}/web`);
    });
  });

  it.effect('a call writing into folders of two stacks runs each scoped Policy once in every folder of its stack it writes into', () => {
    return Effect.gen(function* () {
      const root = yield* monorepo;

      const answer = yield* answerTo(root, root, bashIn(root, 'echo done | tee web/log admin/log api/log'));

      assert.strictEqual(answer, `works in ${root}/web\n\nworks in ${root}/admin\n\nworks in ${root}/api`);
    });
  });

  it.effect('a file below no folder of the stack, or outside the repository, is placed from the session folder, as a call that touches no file is', () => {
    return Effect.gen(function* () {
      const root = yield* monorepo;

      const fromWeb = yield* answerTo(root, `${root}/web`, editIn(root, 'Write', 'docs/guide.md'));
      const fromRoot = yield* answerTo(root, root, editIn(root, 'Write', 'docs/guide.md'));
      const outside = yield* answerTo(root, `${root}/web`, editIn(root, 'Write', '/tmp/notes.md'));
      const noFile = yield* answerTo(root, `${root}/api`, bashIn(root, 'pnpm lint'));

      assert.deepStrictEqual([fromWeb, fromRoot, outside, noFile], [`works in ${root}/web`, 'nothing', `works in ${root}/web`, `works in ${root}/api`]);
    });
  });
});
