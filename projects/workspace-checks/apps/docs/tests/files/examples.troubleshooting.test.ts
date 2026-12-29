import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { Duration, Effect } from 'effect';

import { type ExampleFiles, exampleRepository, exampleText, runExample, withConfig } from '#tests/helpers/example-repository.ts';

/**
 * A case makes a git repository and starts the command, over half a second alone.
 */
const COMMAND_TIMEOUT = Duration.toMillis(Duration.seconds(8));

/**
 * A root manifest the command accepts.
 */
const MANIFEST: ExampleFiles = {
  'package.json': '{ "name": "acme", "type": "module", "workspaces": ["packages/*"] }\n',
};

/**
 * The configuration of the first guide.
 */
const FIRST_CONFIG = 'getting-started/workspace-checks.config.ts';

/**
 * A repository the command fails on: its files, the TypeScript configuration of the examples
 * it holds, the arguments of the command and the name of the example of what it prints.
 */
interface Failure {
  readonly args: readonly string[];
  readonly config: string;
  readonly files: ExampleFiles;
  readonly printed: string;
}

/**
 * The failures of a repository with a TypeScript configuration.
 */
const CONFIGURED: readonly Failure[] = [
  {
    args: ['config', 'check'],
    config: FIRST_CONFIG,
    files: {
      'package.json': '{ "name": "acme", "type": "commonjs", "workspaces": ["packages/*"] }\n',
    },
    printed: 'commonjs',
  },
  {
    args: ['check'],
    config: FIRST_CONFIG,
    files: {
      'package.json': '{ "name": "acme", "type": "module" }\n',
    },
    printed: 'no-workspaces',
  },
  {
    args: ['check'],
    config: FIRST_CONFIG,
    files: {
      ...MANIFEST,
      'workspace-checks.config.json': '{ "checks": [] }\n',
    },
    printed: 'both-configurations',
  },
  {
    args: ['config', 'check'],
    config: 'troubleshooting/unknown-option.config.ts.txt',
    files: MANIFEST,
    printed: 'unknown-option',
  },
  {
    args: ['check', '--check', 'links'],
    config: FIRST_CONFIG,
    files: MANIFEST,
    printed: 'unknown-check',
  },
  {
    args: ['check'],
    config: FIRST_CONFIG,
    files: {
      ...MANIFEST,
      'workspace-checks.baseline.json': '<<<<<<< HEAD\n{}\n',
    },
    printed: 'bad-baseline',
  },
];

/**
 * Runs the command in the repository, which is to fail with the message of the given example and exit code 2.
 */
const assertFails = Effect.fnUntraced(function* (files: ExampleFiles, args: readonly string[], printed: string) {
  const root = yield* exampleRepository(files);
  const run = yield* runExample(root, args);
  const expected = yield* exampleText(`troubleshooting/${printed}.txt`);

  assert.include(run.printed, expected);
  assert.strictEqual(run.exitCode, 2);
});

layer(NodeServices.layer)('The messages of the troubleshooting guide', (it) => {
  it.effect.each(CONFIGURED)(
    '$printed is what the command prints',
    ({ args, config, files, printed }) => {
      return Effect.gen(function* () {
        const configured = yield* withConfig(files, config);

        yield* assertFails(configured, args, printed);
      });
    },
    COMMAND_TIMEOUT,
  );

  it.effect(
    'no-configuration is what the command prints without a configuration',
    () => {
      return assertFails(MANIFEST, ['check'], 'no-configuration');
    },
    COMMAND_TIMEOUT,
  );

  it.effect(
    'codex-line is what `mcp-parity` prints on another setting of Codex',
    () => {
      return assertFails(
        {
          ...MANIFEST,
          '.codex/config.toml': 'model = "gpt-5"\n',
          '.mcp.json': '{ "mcpServers": {} }\n',
          'workspace-checks.config.json': '{ "checks": [{ "id": "mcp-parity", "use": "mcp-parity" }] }\n',
        },
        ['check'],
        'codex-line',
      );
    },
    COMMAND_TIMEOUT,
  );
});
