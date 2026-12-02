import { assert, describe, it } from '@effect/vitest';

import { isConfigCheckCommand, isReadOnlyCommand } from '#src/features/config/model/read-only-command.ts';

/**
 * The folder every command runs from.
 */
const CWD = '/work/repository';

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
    {
      command: 'git -C projects/harness-kit/packages/harness-kit log --oneline',
    },
    {
      command: 'cd src && grep -rn Policy . 2>&1 | head',
    },
    {
      command: 'cat "$(git rev-parse --show-toplevel)/harness.config.ts"',
    },
    {
      command: 'sudo cat /etc/hosts',
    },
    {
      command: 'cat a 2>/dev/null',
    },
    {
      command: 'git log >/dev/null 2>&1',
    },
    {
      command: 'grep -rn x src &>/dev/null',
    },
    {
      command: '(cd src && cat a)',
    },
    {
      command: '{ cat a; ls; } 2>/dev/null',
    },
    {
      command: 'for f in a b; do cat "$f"; done',
    },
  ])('reads only: $command', ({ command }) => {
    assert.isTrue(isReadOnlyCommand(command, CWD));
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
    {
      command: 'cat a && rm b',
    },
    {
      command: 'git status; git push',
    },
    {
      command: 'find . -name "*.tmp" | xargs rm',
    },
    {
      command: 'echo "$(touch marker)"',
    },
    {
      command: 'grep -c x a >&counts.txt',
    },
    {
      command: 'cat <(git log > log.txt)',
    },
    {
      command: "sh -c 'rm -rf build'",
    },
    {
      command: '(cd src && cat a > b)',
    },
    {
      command: '{ cat a; rm b; }',
    },
    {
      command: '(cat a) > b',
    },
    {
      command: 'cat a > /dev/nullx',
    },
    {
      command: "cat 'unterminated",
    },
    {
      command: "printf -v 'a[$(id)]' %s 1",
    },
    {
      command: "x='a[$(id)]'; echo $(( x ))",
    },
    {
      command: `x='a[$(id)]'; echo "\${arr[x]}"`,
    },
    {
      command: `x='$(id)'; echo \${x@P}`,
    },
  ])('does not only read: $command', ({ command }) => {
    assert.isFalse(isReadOnlyCommand(command, CWD));
  });

  it.each([
    {
      command: 'harness-kit config check',
    },
    {
      command: 'npx --no-install harness-kit config check',
    },
    {
      command: 'npm exec -- harness-kit config check',
    },
    {
      command: 'pnpm exec harness-kit config check',
    },
    {
      command: 'pnpm dlx --package @microeinhundert/harness-kit harness-kit config check',
    },
    {
      command: 'bunx harness-kit config check',
    },
    {
      command: 'bun x harness-kit config check',
    },
    {
      command: 'harness-kit --config ./plugin/harness.config.ts config check',
    },
    {
      command: 'harness-kit config check --config=./harness.config.ts',
    },
    {
      command: 'node "projects/harness-kit/packages/harness-kit/dist/cli.mjs" config check',
    },
    {
      command: 'node --min-semi-space-size=16 "$CLAUDE_PROJECT_DIR/node_modules/@microeinhundert/harness-kit/dist/cli.mjs" config check',
    },
  ])('runs the config check: $command', ({ command }) => {
    assert.isTrue(isConfigCheckCommand(command, CWD));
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
      command: 'pnpm harness-kit-helper config check',
    },
    {
      command: 'bun x',
    },
    {
      command: 'harness-kit config check; rm -rf build',
    },
    {
      command: 'harness-kit config check > report.txt',
    },
    {
      command: 'node --require ./setup.cjs projects/harness-kit/packages/harness-kit/dist/cli.mjs config check',
    },
    {
      command: 'node --import=./setup.mjs projects/harness-kit/packages/harness-kit/dist/cli.mjs config check',
    },
  ])('does not run the config check alone: $command', ({ command }) => {
    assert.isFalse(isConfigCheckCommand(command, CWD));
  });
});
