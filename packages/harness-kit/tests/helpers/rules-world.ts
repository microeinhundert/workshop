import { type FileTree, temporaryDirectory } from '@studio/test-kit/shared/lib/temporary-files.ts';
import { Array, Effect, FileSystem, Function, Match, Order, Path, type Schema, String } from 'effect';

import { ConfigChain, type ConfigChainFiles } from '#src/features/config/model/config-chain.ts';
import { projectResolverFor } from '#src/features/project/lib/configured-resolver.ts';
import { PolicyRoot } from '#src/features/project/model/policy-root.ts';
import { ProjectResolver } from '#src/features/project/model/project-resolver.ts';
import { DEFAULT_PROJECT_SETTINGS, type ProjectSettings } from '#src/features/project/model/project-settings.ts';
import { RULES_CONSTRUCTOR } from '#src/features/rules/lib/rules-sync.ts';
import { sessionStartIn } from '#src/features/testing/lib/hook-payloads.ts';
import { git } from '#tests/helpers/git-checkout.ts';
import { withEnvironment } from '#tests/helpers/session-state.ts';

/**
 * A git repository with the given files, removed with the test's scope; its root.
 */
export const gitRepository = Effect.fnUntraced(function* (files: FileTree = {}) {
  const root = yield* temporaryDirectory(files);
  yield* git(root, ['init', '--quiet']);

  return root;
});

/**
 * Where a rules sync runs: the payload's `cwd`, the environment (`CLAUDE_PROJECT_DIR`, `HOME`, `CLAUDE_CONFIG_DIR`;
 * nothing else is set), the project settings its resolver is built with (no catalog by default) and the configuration
 * files the hook loaded (none by default).
 */
export interface RulesSession {
  readonly configFiles?: readonly string[];
  readonly cwd: string;
  readonly env?: { readonly [Name in string]: string };
  readonly projects?: ProjectSettings;
}

/**
 * The context the rules Policy with the given options adds at a session start, empty when it adds none.
 */
export const rulesStart = Effect.fnUntraced(function* (options: Schema.Json, session: RulesSession) {
  const rule = yield* Effect.fromResult(RULES_CONSTRUCTOR.requireRule(options));
  const resolver = yield* projectResolverFor(session.projects ?? DEFAULT_PROJECT_SETTINGS);

  const chain: ConfigChainFiles = {
    allowFiles: [],
    files: session.configFiles ?? [],
  };

  const decision = yield* rule.run(sessionStartIn(session.cwd)).pipe(
    Effect.provideService(
      PolicyRoot,
      PolicyRoot.of({
        root: session.cwd,
      }),
    ),
    Effect.provideService(ProjectResolver, resolver),
    Effect.provideService(ConfigChain, chain),
    withEnvironment(session.env ?? {}),
  );

  return Match.value(decision).pipe(
    Match.tag('Context', (context) => {
      return context.text;
    }),
    Match.orElse(Function.constant('')),
  );
});

/**
 * The files below a folder, each as `<path relative to it>: <its text, trimmed>`, by path; none when the folder does not
 * exist.
 */
export const filesBelow = Effect.fnUntraced(function* (folder: string) {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  const exists = yield* fileSystem.exists(folder);

  if (!exists) {
    return Array.empty<string>();
  }

  const names = yield* fileSystem.readDirectory(folder, {
    recursive: true,
  });

  const files = yield* Effect.filter(names, (name) => {
    return Effect.map(fileSystem.stat(path.join(folder, name)), (info) => {
      return info.type === 'File';
    });
  });

  return yield* Effect.forEach(
    Array.sort(files, Order.String),
    (name) => {
      return Effect.map(fileSystem.readFileString(path.join(folder, name)), (text) => {
        return `${name}: ${String.trim(text)}`;
      });
    },
    {
      concurrency: 1,
    },
  );
});
