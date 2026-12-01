import { unindent } from '@studio/effect-kit';
import { git } from '@studio/test-kit/shared/lib/hermetic-git.ts';
import { type FileTree, temporaryDirectory, writeFiles } from '@studio/test-kit/shared/lib/temporary-files.ts';
import { Config, Effect, FileSystem, Path, Record, Schema, Tuple } from 'effect';

import type { HookInput } from '#src/features/hook/model/claude-code/hook-input-codec.ts';
import { runHook } from '#src/features/testing/lib/hook-run.ts';
import { configProject } from '#tests/helpers/config-files.ts';
import { commitAll } from '#tests/helpers/git-repositories.ts';
import { withEnvironment } from '#tests/helpers/session-state.ts';

/**
 * The folder of the reference configuration in this package, which a world copies whole.
 */
const REFERENCE_FOLDER = ['..', '..', 'tooling', 'reference-config'];

/**
 * The module of the reference configuration that holds its default export, which `--config` names.
 */
const ENTRY_MODULE = 'reference-harness.ts';

/**
 * Read, write and execute for the owner, read and execute for everyone else.
 */
const EXECUTABLE_MODE = 0o755;

/**
 * A stand-in adapter of the kit's protocol: it answers an operation with the response in `<name>-answers/<operation>.json`
 * beside it, and refuses any other as `not_found`. The forge classifies every command as `none` (no forge command)
 * unless a world answers otherwise.
 */
const ADAPTER_SCRIPT = unindent`
  #!/bin/sh
  cat > /dev/null
  answer="$(dirname "$0")/$(basename "$0")-answers/$1.json"
  if [ -f "$answer" ]; then
    cat "$answer"
    exit 0
  fi
  printf '%s\n' '{"protocol": 1, "error": {"kind": "not_found", "message": "the stand-in has no answer"}}'
  exit 1
`;

/**
 * The operations the stand-in forge supports.
 */
const FORGE_OPERATIONS = ['classify_command', 'compare', 'pr_commits', 'pr_files', 'pr_get', 'pr_list', 'pr_threads', 'repo_get', 'whoami'];

/**
 * What the stand-in tracker says of itself: its operations, its keys (`PROJ-123`), its issue URLs and its MCP write
 * tools.
 */
const TRACKER_CAPABILITIES = {
  cli_write_patterns: [],
  create_patterns: [],
  issue_url_template: 'https://tracker.example.com/browse/{key}',
  key_pattern: '[A-Z][A-Z0-9]*-[0-9]+',
  mcp_write_tools: ['mcp__tracker__create_issue', 'mcp__tracker__update_issue'],
  operations: ['active_sprint', 'children', 'fields', 'get_issue', 'search', 'transition', 'whoami'],
};

/**
 * The responses of a stand-in adapter by operation, each `{ protocol: 1, output }` as the operation encodes it.
 */
export type AdapterAnswers = {
  readonly [Operation in string]: Schema.Json;
};

/**
 * A response of the protocol that carries the given output.
 */
export const answer = (output: Schema.Json): Schema.Json => {
  return {
    output,
    protocol: 1,
  };
};

/**
 * An operation's response of the protocol carrying the given output, as JSON text its own codec writes.
 */
export const encodedAnswer = <Output, Encoded>(
  response: Schema.Codec<
    {
      readonly output: Output;
      readonly protocol: 1;
    },
    Encoded
  >,
  output: Output,
) => {
  return Schema.encodeEffect(Schema.fromJsonString(response))({
    output,
    protocol: 1,
  }).pipe(Effect.orDie);
};

/**
 * What a reference world holds: the stand-in adapters' answers and the files of the configuration's folder and of the
 * repository.
 */
export interface ReferenceSetup {
  readonly forge?: AdapterAnswers;
  readonly harness?: FileTree;
  readonly repository?: FileTree;
  readonly tracker?: AdapterAnswers;
}

/**
 * The files of a stand-in adapter and its answers, below the configuration's `adapters/`.
 */
const adapterFiles = (name: string, answers: AdapterAnswers): FileTree => {
  return {
    [`adapters/${name}`]: ADAPTER_SCRIPT,
    ...Record.mapKeys(answers, (operation) => {
      return `adapters/${name}-answers/${operation}.json`;
    }),
  };
};

/**
 * The modules of the reference configuration in this package, by name.
 */
const referenceModules = Effect.gen(function* () {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  const source = path.join(import.meta.dirname, ...REFERENCE_FOLDER);
  const modules = yield* fileSystem.readDirectory(source);

  const texts = yield* Effect.forEach(
    modules,
    (module) => {
      return Effect.map(fileSystem.readFileString(path.join(source, module)), (text) => {
        return Tuple.make(module, text);
      });
    },
    {
      concurrency: 'unbounded',
    },
  );

  const files: FileTree = Record.fromEntries(texts);

  return files;
});

/**
 * The reference configuration's folder, copied whole as a project keeps it, with the stand-in adapters and the given
 * files: the path of its entry module.
 */
const harnessFolder = Effect.fnUntraced(function* (setup: ReferenceSetup) {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  const modules = yield* referenceModules;

  const folder = yield* configProject({
    ...modules,
    ...adapterFiles('forge', {
      capabilities: answer({
        operations: FORGE_OPERATIONS,
      }),
      classify_command: answer({
        kind: 'none',
      }),
      ...setup.forge,
    }),
    ...adapterFiles('tracker', {
      capabilities: answer(TRACKER_CAPABILITIES),
      ...setup.tracker,
    }),
    ...setup.harness,
  });

  yield* fileSystem.chmod(path.join(folder, 'adapters', 'forge'), EXECUTABLE_MODE);
  yield* fileSystem.chmod(path.join(folder, 'adapters', 'tracker'), EXECUTABLE_MODE);

  return path.join(folder, ENTRY_MODULE);
});

/**
 * A clone of a bare repository named `web-app` (the catalog's application) holding the given files, committed on `main`
 * and pushed to `origin`, which the clone tracks.
 */
const projectClone = Effect.fnUntraced(function* (files: FileTree) {
  const path = yield* Path.Path;
  const folder = yield* temporaryDirectory();
  const root = path.join(folder, 'web-app');

  yield* git(folder, ['init', '--quiet', '--bare', 'web-app.git']);
  yield* git(folder, ['clone', '--quiet', 'web-app.git', root]);
  yield* git(root, ['checkout', '--quiet', '-b', 'main']);
  yield* writeFiles(root, files);
  yield* commitAll(root, 'Start the project', '2026-01-01T10:00:00Z');
  yield* git(root, ['push', '--quiet', '-u', 'origin', 'main']);

  return root;
});

/**
 * A project run by the reference configuration: its repository's root, the configuration's path, and the hook as it
 * answers a call there.
 */
export const referenceWorld = Effect.fnUntraced(function* (setup: ReferenceSetup = {}) {
  const config = yield* harnessFolder(setup);
  const root = yield* projectClone(setup.repository ?? {});
  const home = yield* temporaryDirectory();
  const programs = yield* Config.String('PATH').pipe(Config.withDefault(''));

  // The session's environment: the project, a home folder of its own, and the test's own `PATH`, which the toolchain
  // check looks for the required programs on.
  const environment = withEnvironment({
    CLAUDE_PROJECT_DIR: root,
    HOME: home,
    PATH: programs,
  });

  return {
    config,
    environment,
    root,
    run: (input: HookInput) => {
      return runHook(config, input).pipe(environment);
    },
  };
});
