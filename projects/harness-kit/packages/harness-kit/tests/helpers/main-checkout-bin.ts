import { unindent } from '@microeinhundert/effect-kit';
import { temporaryDirectory } from '@microeinhundert/test-kit';
import { Effect, FileSystem, Path, pipe, String } from 'effect';

import { hookPayloadOf } from '#src/features/testing/lib/hook-payloads.ts';
import { runBundledBinIn, runBundledBinTimedIn } from '#tests/helpers/bundled-bin.ts';
import { configProject } from '#tests/helpers/config-files.ts';
import { repositoryWithWorktree } from '#tests/helpers/git-checkout.ts';
import { bashIn } from '#tests/helpers/protected-project.ts';

/**
 * What another Policy of the process refuses, whatever else the line does.
 */
export const FORBIDDEN = 'forbidden-word';

/**
 * How `main-checkout-commands` is configured for a run.
 */
export interface PolicySettings {
  /**
   * Whether a Policy that reads the same line without a bound of its own runs beside it.
   */
  readonly besideReader: boolean;
  readonly failMode: 'closed' | 'open';
  readonly unknown: 'allow' | 'refuse';
}

/**
 * The settings of the Policy where a configuration names none.
 */
export const BY_DEFAULT: PolicySettings = {
  besideReader: false,
  failMode: 'open',
  unknown: 'allow',
};

/**
 * The entry of a Policy that parses each Bash line for the files it writes, whatever that costs.
 */
const READER = "{ id: 'new-file', options: { glob: 'db/migrate/*.rb', hint: 'a UTC timestamp', nameRegex: '^([0-9]{14})_' }, use: 'new-file' },";

/**
 * A configuration with a Policy that refuses {@link FORBIDDEN}, listed first so that its reason is the one shown, and
 * `main-checkout-commands` under the given settings.
 */
const configWith = ({ besideReader, failMode, unknown }: PolicySettings) => {
  return unindent`
    import { DecisionSchema, defineConfig, type HookInput } from '@microeinhundert/harness-kit';
    import { Duration, Effect, Option } from '@microeinhundert/harness-kit/effect';

    const isForbidden = (input: HookInput): boolean => {
      return input._tag === 'PreToolUse' && Option.exists(input.toolInput.command, (command) => command.includes('${FORBIDDEN}'));
    };

    export default defineConfig({
      policies: [
        {
          events: ['PreToolUse'],
          failMode: 'closed',
          id: 'no-forbidden-word',
          run: (input: HookInput) => {
            if (isForbidden(input)) {
              return Effect.succeed(DecisionSchema.cases.Deny.make({ fix: 'Leave it out.', reason: 'That word is forbidden here.' }));
            }

            return Effect.succeed(DecisionSchema.cases.Allow.make({}));
          },
          timeout: Duration.seconds(10),
          tools: ['Bash'],
        },
        ${besideReader ? READER : ''}
        { failMode: '${failMode}', id: 'main-checkout-commands', options: { unknown: '${unknown}' }, use: 'main-checkout-commands' },
      ],
    });
  `;
};

/**
 * The folders a line of these tests names beside the main checkout and the worktree.
 */
interface NamedFolders {
  readonly main: string;
  readonly unentered: string;
}

/**
 * A line with its placeholders filled in: `COMMIT`, a commit in the main checkout, `MAIN`, the main checkout, and
 * `UNENTERED`, the folder of {@link unenteredFolders}.
 */
const filled = (line: string, { main, unentered }: NamedFolders) => {
  return pipe(line, String.replaceAll('COMMIT', `git -C ${main} commit`), String.replaceAll('MAIN', main), String.replaceAll('UNENTERED', unentered));
};

/**
 * A folder of paths the file system does not resolve: `locked/link`, a link to the main checkout in a folder without
 * permissions, which are given back as the scope ends so that it can be removed; `loop`, a link to itself; and
 * `file/below`, below a file.
 */
const unenteredFolders = Effect.fnUntraced(function* (main: string) {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;

  const root = yield* temporaryDirectory({
    file: '',
    'locked/kept': '',
  });

  const locked = path.join(root, 'locked');

  yield* fileSystem.symlink(main, path.join(locked, 'link'));
  yield* fileSystem.symlink(path.join(root, 'loop'), path.join(root, 'loop'));
  yield* Effect.acquireRelease(fileSystem.chmod(locked, 0o000), () => {
    return Effect.orDie(fileSystem.chmod(locked, 0o700));
  });

  return root;
});

/**
 * The bundled hook of one repository under the default settings of the Policy: what it answers a Bash call of a line
 * from its linked worktree, a process of its own for each, any number of them at once.
 */
export const bundledHook = Effect.gen(function* () {
  const { main, worktree } = yield* repositoryWithWorktree(false);

  const project = yield* configProject({
    'harness.config.ts': configWith(BY_DEFAULT),
  });

  return (line: string) => {
    const command = filled(line, {
      main,
      unentered: '',
    });

    return runBundledBinIn(project, ['hook', 'PreToolUse'], hookPayloadOf(bashIn(worktree, command)));
  };
});

/**
 * What the bundled hook, a process of its own for each call, answers a Bash call of a line from a linked worktree under
 * the given settings, with how long it ran. What a line that nests close to what the call stack holds is answered with
 * shows only so: in a process that parsed before, the parser takes less of the stack.
 */
export const bundledAnswer = Effect.fnUntraced(function* (line: string, settings: PolicySettings) {
  const { main, worktree } = yield* repositoryWithWorktree(false);
  const unentered = yield* unenteredFolders(main);

  const project = yield* configProject({
    'harness.config.ts': configWith(settings),
  });

  const command = filled(line, {
    main,
    unentered,
  });

  return yield* runBundledBinTimedIn(project, ['hook', 'PreToolUse'], hookPayloadOf(bashIn(worktree, command)));
});
