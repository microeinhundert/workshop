import { git } from '@microeinhundert/git/testing';
import { type FileTree, temporaryDirectory, withEnvironment } from '@microeinhundert/test-kit';
import { Array, Effect, FileSystem, Function, Match, Order, Path, pipe, type Schema, String } from 'effect';

import type { RuleEntry } from '#src/features/config/model/policy-constructor.ts';
import { makeProjectResolver } from '#src/features/project/lib/configured-resolver.ts';
import { PolicyRoot } from '#src/features/project/model/policy-root.ts';
import { ProjectResolver } from '#src/features/project/model/project-resolver.ts';
import { DEFAULT_PROJECT_SETTINGS, type ProjectSettings } from '#src/features/project/model/project-settings.ts';
import { RULES_CONSTRUCTOR } from '#src/features/rules/lib/rules-constructor.ts';
import { sessionStartIn } from '#src/features/testing/lib/hook-payloads.ts';

/**
 * A git repository with the given files, removed with the test's scope; its root.
 */
export const gitRepository = Effect.fnUntraced(function* (files: FileTree = {}) {
  const root = yield* temporaryDirectory(files);
  yield* git(root, ['init', '--quiet']);

  return root;
});

/**
 * Where a rules sync runs: the environment (`HOME`, `CLAUDE_CONFIG_DIR`; nothing else is set),
 * the project settings its resolver is built with (no catalog by default) and the entry the rule is built for, with the
 * folder of the configuration file that names it (none by default).
 */
export interface RulesSession {
  /**
   * The folder the sync runs in, the payload's `cwd`.
   */
  readonly cwd: string;
  readonly entry?: RuleEntry;
  readonly env?: { readonly [Name in string]: string };
  readonly projects?: ProjectSettings;
}

/**
 * What the rules Policy with the given options reports when a sync runs it, empty when it reports nothing.
 */
export const rulesStart = Effect.fnUntraced(function* (options: Schema.Json, session: RulesSession) {
  const rule = yield* Effect.fromResult(RULES_CONSTRUCTOR.requireRule(options, session.entry ?? {}));
  const resolver = yield* makeProjectResolver(session.projects ?? DEFAULT_PROJECT_SETTINGS);

  const decision = yield* rule.run(sessionStartIn(session.cwd)).pipe(
    Effect.provideService(
      PolicyRoot,
      PolicyRoot.of({
        root: session.cwd,
      }),
    ),
    Effect.provideService(ProjectResolver, resolver),
    withEnvironment(session.env ?? {}),
  );

  return Match.value(decision).pipe(
    Match.tag('Context', (context) => {
      return context.text;
    }),
    Match.tag('Allow', 'Ask', 'BlockStop', 'Deny', Function.constant('')),
    Match.exhaustive,
  );
});

/**
 * The files below a folder, each as `<path relative to it>: <its text, trimmed>`, by path, without the manifests the
 * rules Policy keeps beside the rules; none when the folder does not exist.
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
      return info.type === 'File' && !pipe(path.basename(name), String.startsWith('.harness-rules.'));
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

/**
 * The options that copy the rules of the given harness folder into the default target.
 */
export const optionsFor = (harness: string): Schema.Json => {
  return {
    sources: [
      {
        from: `${harness}/rules`,
        scope: 'always',
      },
    ],
  };
};
