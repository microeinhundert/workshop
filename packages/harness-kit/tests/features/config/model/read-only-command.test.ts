import { assert, describe, it } from '@effect/vitest';

import { isConfigCheckCommand, isReadOnlyCommand } from '#src/features/config/model/read-only-command.ts';

describe('Read-only commands', () => {
  it.each([
    {
      command: 'git status',
    },
    {
      command: 'cat harness.config.ts',
    },
    {
      command: "grep -rn 'defineConfig(' src | head -20",
    },
    {
      command: 'find . -name "*.ts"',
    },
    {
      command: 'rg --files',
    },
    {
      command: 'ls -la',
    },
  ])('reads only: $command', ({ command }) => {
    assert.isTrue(isReadOnlyCommand(command));
  });

  it.each([
    {
      command: 'rm -rf build',
    },
    {
      command: 'cat a > b',
    },
    {
      command: 'git status && git push',
    },
    {
      command: 'echo $(rm -rf build)',
    },
    {
      command: 'git commit -m "fix"',
    },
    {
      command: 'git diff --output=patch.diff',
    },
    {
      command: 'find . -delete',
    },
    {
      command: 'rg --pre ./script pattern',
    },
    {
      command: 'cat x | sh',
    },
    {
      command: '',
    },
  ])('does not only read: $command', ({ command }) => {
    assert.isFalse(isReadOnlyCommand(command));
  });

  it.each([
    {
      command: 'harness-kit config check',
    },
    {
      command: 'npx --no-install harness-kit config check',
    },
    {
      command: 'harness-kit --config ./plugin/harness.config.ts config check',
    },
    {
      command: 'harness-kit config check --config=./harness.config.ts',
    },
    {
      command: 'node "packages/harness-kit/dist/cli.mjs" config check',
    },
  ])('runs the config check: $command', ({ command }) => {
    assert.isTrue(isConfigCheckCommand(command));
  });

  it.each([
    {
      command: 'harness-kit settings sync',
    },
    {
      command: 'harness-kit config check | tee out',
    },
    {
      command: 'harness-kit',
    },
    {
      command: 'node build.mjs config check',
    },
    {
      command: 'harness-kit config check; rm -rf build',
    },
  ])('does not run the config check alone: $command', ({ command }) => {
    assert.isFalse(isConfigCheckCommand(command));
  });
});
