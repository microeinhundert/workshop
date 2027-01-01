import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { temporaryDirectory } from '@microeinhundert/test-kit';
import { Array, Effect, FileSystem, Schema, String, Tuple } from 'effect';

import { HookInputSchema } from '#src/features/hook/model/claude-code/hook-input-codec.ts';
import { hookPayloadOf, preToolUse } from '#src/features/testing/lib/hook-payloads.ts';
import { runBundledBinIn } from '#tests/helpers/bundled-bin.ts';
import { repositoryConfigProject } from '#tests/helpers/repository-files.ts';
import { isPassed } from '#tests/helpers/repository-policies.ts';

/**
 * How long a case may run: one bundled hook run per command, on a loaded machine.
 */
const CASE_TIMEOUT = 60_000;

/**
 * How many hooks answer at once, each a process of its own.
 */
const HOOKS_AT_ONCE = 4;

/**
 * The files of a repository of npm workspaces, by path: the root, the workspaces `cart` and `tax`, a
 * workspace whose manifest does not parse, one whose manifest is a folder, and a folder without one.
 * `tracker:check` is a script of `cart` alone, and `quiet` one of the root that prints nothing and
 * fails. The root names its workspaces in each form npm takes, one of them outside the repository, and
 * one that reaches an installed package, which is no workspace and has the script `nowhere:check`.
 */
const SHOP_FILES = {
  'docs/notes.md': '',
  'libs/node_modules/installed/package.json': '{ "scripts": { "nowhere:check": "true" } }',
  'package.json': '{ "workspaces": ["./packages/*", "/libs/**", "./", "../elsewhere/*", "{libs,../elsewhere}/*"], "scripts": { "quiet": "exit 1", "root:check": "true" } }',
  'packages/box/package.json/notes.md': '',
  'packages/broken/package.json': '{ "scripts": ',
  'packages/cart/package.json': '{ "scripts": { "test": "true", "tracker:check": "true" } }',
  'packages/tax/package.json': '{ "scripts": { "test": "true" } }',
  'packages/tax/src/total.ts': '',
};

/**
 * The files of a repository whose workspaces lie in a folder that nobody may enter ({@link lockedHook}). The one there
 * has the script `test`, so that a test run by root, who may enter it, sees the same answers.
 */
const LOCKED_FILES = {
  'locked/cart/package.json': '{ "scripts": { "test": "true" } }',
  'package.json': '{ "workspaces": ["locked/*"] }',
};

/**
 * A run of a missing script in a line as long as the Policy reads (`READ_LIMIT` of the configuration).
 */
const LONGEST_LINE = String.padEnd('npm run -s nope # ', 10_000, 'a');

/**
 * What the hook prints for a call it adds context to, as far as these tests read it.
 */
const NotedAnswerSchema = Schema.Struct({
  hookSpecificOutput: Schema.Struct({
    additionalContext: Schema.String,
    hookEventName: Schema.Literal('PreToolUse'),
  }),
});

/**
 * Reads the context the hook adds to a call.
 */
const decodeNotedAnswer = Schema.decodeEffect(Schema.fromJsonString(NotedAnswerSchema));

/**
 * What the note says of the scripts a folder lacks, `SHOP` standing for the repository.
 */
const lacking = (folder: string, scripts: string) => {
  return `${folder}/package.json has no script ${scripts} as this call starts, and \`npm run -s\` says nothing of a script that is not there: it prints nothing and exits with 1, which is no pass.`;
};

/**
 * What the note adds where another manifest of the repository has a script of that name.
 */
const ELSEWHERE = 'Another package.json of the repository has a script of that name, so it may be meant with `--prefix <folder>`.';

/**
 * The bundled hook, under the repository's own configuration, answering Bash
 * calls made in the root of a repository, which `SHOP` names in a command.
 */
const hookIn = Effect.fnUntraced(function* (shop: string) {
  const project = yield* repositoryConfigProject();

  return {
    answerTo: (command: string) => {
      const call = HookInputSchema.cases.PreToolUse.make({
        ...preToolUse(String.replaceAll(command, 'SHOP', shop)),
        cwd: shop,
      });

      return runBundledBinIn(project, ['hook', 'PreToolUse'], hookPayloadOf(call));
    },
    shop,
  };
});

/**
 * The hook in a repository of npm workspaces ({@link SHOP_FILES}).
 */
const shopHook = Effect.flatMap(temporaryDirectory(SHOP_FILES), hookIn);

/**
 * The hook in a repository whose workspaces' folder nobody may enter until the test ends ({@link LOCKED_FILES}).
 */
const lockedHook = Effect.gen(function* () {
  const fileSystem = yield* FileSystem.FileSystem;
  const shop = yield* temporaryDirectory(LOCKED_FILES);
  const locked = `${shop}/locked`;

  yield* Effect.acquireRelease(fileSystem.chmod(locked, 0o000), () => {
    return Effect.orDie(fileSystem.chmod(locked, 0o700));
  });

  return yield* hookIn(shop);
});

/**
 * What a hook adds to each command's call, `SHOP` standing for the
 * repository; it fails for a call it does not add anything to.
 */
const notesOn = Effect.fnUntraced(function* (commands: readonly string[], hook: typeof shopHook = shopHook) {
  const { answerTo, shop } = yield* hook;

  return yield* Effect.forEach(
    commands,
    Effect.fnUntraced(function* (command) {
      const { exitCode, stderr, stdout } = yield* answerTo(command);

      assert.deepStrictEqual([command, exitCode, stderr, String.isNonEmpty(stdout)], [command, 0, '', true]);

      const answer = yield* decodeNotedAnswer(stdout);

      return String.replaceAll(answer.hookSpecificOutput.additionalContext, shop, 'SHOP');
    }),
    {
      concurrency: HOOKS_AT_ONCE,
    },
  );
});

/**
 * The commands whose call a hook does not let pass without a word, each with its answer.
 */
const spokenOn = Effect.fnUntraced(function* (commands: readonly string[], hook: typeof shopHook = shopHook) {
  const { answerTo } = yield* hook;

  const answers = yield* Effect.forEach(
    commands,
    (command) => {
      return Effect.map(answerTo(command), (answer) => {
        return Tuple.make(command, answer);
      });
    },
    {
      concurrency: HOOKS_AT_ONCE,
    },
  );

  return Array.filter(answers, ([, answer]) => {
    return !isPassed(answer);
  });
});

// A live clock, since the hook runs in a process of its own.
layer(NodeServices.layer, {
  excludeTestServices: true,
})("The repository's missing-script Policy", (it) => {
  it.effect(
    'says which script is missing in which package.json, and that another one has it',
    () => {
      return Effect.gen(function* () {
        const notes = yield* notesOn(['npm run -s tracker:check', 'npm run -s nowhere:check']);

        assert.deepStrictEqual(notes, [`${lacking('SHOP', '`tracker:check`')} ${ELSEWHERE}`, lacking('SHOP', '`nowhere:check`')]);
      });
    },
    CASE_TIMEOUT,
  );

  it.effect(
    'says so of every script a line lacks, once each',
    () => {
      return Effect.gen(function* () {
        const notes = yield* notesOn(['npm run -s nope; npm run -s root:check; npm run -s nah; npm run -s nope --prefix SHOP; npm run -s root:check --prefix packages/tax']);

        assert.deepStrictEqual(notes, [`${lacking('SHOP', '`nope` or `nah`')}\n\n${lacking('SHOP/packages/tax', '`root:check`')} ${ELSEWHERE}`]);
      });
    },
    CASE_TIMEOUT,
  );

  it.effect(
    'keeps to what it can read where a folder may not be entered',
    () => {
      return Effect.gen(function* () {
        const notes = yield* notesOn(['npm run -s nope'], lockedHook);
        const spoken = yield* spokenOn(['cd locked/cart && npm run -s test', 'npm run -s test --prefix locked/cart'], lockedHook);

        assert.deepStrictEqual([notes, spoken], [[lacking('SHOP', '`nope`')], []]);
      });
    },
    CASE_TIMEOUT,
  );

  it.effect.each([
    {
      commands: ['npm run --silent nope', 'npm run nope -s', 'npm -s run nope', 'npm run-script -s nope', "npm run -s 'nope'", 'npm run -s nope -- --fix "$FILES"', LONGEST_LINE],
      folder: 'SHOP',
      kind: 'however the run is written',
    },
    {
      commands: ['npm run -s nope | tail -5', 'npm run -s nope; echo done', 'npm run -s nope || true', 'npm run -s nope > /dev/null 2>&1', 'npm run -s nope &> run.log &'],
      folder: 'SHOP',
      kind: 'where the line hides how the run ends',
    },
    {
      commands: ['npm run -s root:check && npm run -s nope', 'echo start\nnpm run -s nope', 'time npm run -s nope', 'CI=true npm run -s nope', 'npm run -s \\\n  nope', 'npm run -s nope # the check', 'npm run -s nope; for file in a b; do echo $file; done'],
      folder: 'SHOP',
      kind: 'within a compound command',
    },
    {
      commands: ['for folder in packages/*; do npm run -s nope; done', 'echo $(npm run -s nope)', 'cd packages/tax | cat; npm run -s nope', '(cd packages/tax); npm run -s nope', 'pushd packages && npm run -s nope'],
      folder: 'SHOP',
      kind: 'in a loop, in a substitution, and behind a change of folder that leads out of no package',
    },
    {
      commands: [
        'npm run -s nope --prefix packages/tax',
        'npm run -s nope --prefix=packages/tax',
        'npm --prefix SHOP/packages/tax run -s nope',
        'npm run -s nope -C packages/tax',
        'npm run -s nope --prefix packages/cart --prefix packages/tax',
        'cd "$ELSEWHERE" && npm run -s nope --prefix SHOP/packages/tax',
      ],
      folder: 'SHOP/packages/tax',
      kind: 'in the folder --prefix names',
    },
    {
      commands: [
        'cd packages/tax && npm run -s nope',
        'cd "SHOP/packages/tax"; npm run -s nope',
        'cd packages && cd tax && npm run -s nope',
        'cd packages/tax || exit 1; npm run -s nope',
        'cd packages/cart && npm run -s nope --prefix ../tax',
        'cd packages/tax/src && npm run -s nope',
        '(cd packages/tax && npm run -s nope)',
        'if cd packages/tax; then npm run -s nope; fi',
        "sh -c 'cd packages/tax && npm run -s nope'",
      ],
      folder: 'SHOP/packages/tax',
      kind: 'in the folder a cd in front of the run leads to, or the nearest one above it with a package.json',
    },
    {
      commands: ['npm pkg set scripts.nope="true" && npm run -s nope', 'false && npm run -s nope'],
      folder: 'SHOP',
      kind: 'as the package.json is when the call starts, whatever the line does first',
    },
  ])(
    'notes a missing script $kind',
    ({ commands, folder }) => {
      return Effect.gen(function* () {
        const notes = yield* notesOn(commands);

        assert.deepStrictEqual(
          notes,
          Array.map(commands, () => {
            return lacking(folder, '`nope`');
          }),
        );
      });
    },
    CASE_TIMEOUT,
  );

  it.effect.each([
    {
      commands: ['npm run -s quiet', 'npm run -s tracker:check --prefix packages/cart', 'cd packages/cart && npm run -s tracker:check | tail -5', 'cd docs && npm run -s quiet'],
      kind: 'the script is there',
    },
    {
      commands: ['npm run nope', 'npm run nope --prefix packages/tax', 'npm run nope -- -s', 'npm run -s', 'npm run -s env', 'npm run -s --if-present nope', 'npm ci'],
      kind: 'npm names the script itself, or runs none',
    },
    {
      commands: ['npm run -s "$SCRIPT"', 'npm run -s nope $OPTIONS', 'npm run -s nope$SUFFIX', 'npm run -s no*', 'npm run -s $(cat script)', 'npm run -s nope -w packages/tax', 'npm run -s nope --prefix'],
      kind: 'the script is not to be read from the line',
    },
    {
      commands: [
        'cd "$FOLDER" && npm run -s nope',
        'cd ~/shop && npm run -s nope',
        'cd - && npm run -s nope',
        'test -d packages || cd docs; npm run -s nope',
        'for folder in packages/*; do cd "$folder" && npm run -s nope; done',
        'npm run -s nope --prefix "$FOLDER"',
        'npm run -s nope --prefix nowhere',
        'npm run -s nope --prefix docs',
        'cd nowhere && npm run -s nope',
        'npm run -s nope --prefix packages/broken',
        'npm run -s nope --prefix packages/box',
        'npm run -s nope --prefix package.json',
        'cd package.json && npm run -s nope',
      ],
      kind: 'the folder, or what its package.json holds, is not to be read',
    },
    {
      commands: ['ssh host npm run -s nope', "ssh host 'cd SHOP && npm run -s nope'", 'ssh host npm run -s nope --prefix SHOP/packages/tax', 'cat options | xargs npm run -s nope', 'parallel npm run -s nope ::: --if-present'],
      kind: 'the program in front of the run takes it to another host, or gives it words of its own',
    },
    {
      commands: ["npm run -s nope; echo 'done", 'npm run -s nope && (cd docs', 'npm run -s nope; sh -c "echo \'done"', String.concat(LONGEST_LINE, 'a')],
      kind: 'the line, or a script in it, is no complete command, or the line is too long',
    },
    {
      commands: ['echo "npm run -s nope"', "git commit -m 'npm run -s nope'", 'cat > notes.md <<EOF\nnpm run -s nope\nEOF', '# npm run -s nope', 'git grep npm run -s nope'],
      kind: 'the line only speaks of a run, or hands it to another command',
    },
  ])(
    'says nothing where $kind',
    ({ commands }) => {
      return Effect.gen(function* () {
        const spoken = yield* spokenOn(commands);

        assert.deepStrictEqual(spoken, []);
      });
    },
    CASE_TIMEOUT,
  );
});
