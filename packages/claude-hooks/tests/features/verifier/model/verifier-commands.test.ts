import { assert, describe, it } from '@effect/vitest';
import { assertFailure, assertSuccess } from '@effect/vitest/utils';
import { Array } from 'effect';

import { requireAdmittedVerifierCommand, VERIFIER_COMMANDS, VERIFIER_COMMANDS_TEXT } from '#src/features/verifier/model/verifier-commands.ts';
import { CommandRefused } from '#src/shared/model/hook-failures.ts';

describe('Verifier commands', () => {
  it.each([
    {
      command: 'npm run check',
    },
    {
      command: 'npm run lint',
    },
    {
      command: 'npm run typecheck',
    },
    {
      command: 'npm run fmt:check',
    },
    {
      command: 'npm run boundaries',
    },
    {
      command: 'npm run test -- --filter=@studio/site',
    },
    {
      command: 'git status',
    },
    {
      command: 'git diff --stat HEAD~1',
    },
    {
      command: 'git log --oneline -5',
    },
    {
      command: 'node -v',
    },
  ])('admits $command', ({ command }) => {
    const admission = requireAdmittedVerifierCommand(command);

    assertSuccess(admission, command);
  });

  it('admits a check surrounded by whitespace as the trimmed command', () => {
    const admission = requireAdmittedVerifierCommand('  npm run check\n');

    assertSuccess(admission, 'npm run check');
  });

  it.each([
    {
      command: 'npm run fmt',
    },
    {
      command: 'npm install',
    },
    {
      command: 'npm run check; rm -rf apps',
    },
    {
      command: 'npm run check && git commit -am checked',
    },
    {
      command: 'npm run check > checks.txt',
    },
    {
      command: 'npm run test -- --filter=$(touch marker)',
    },
    {
      command: 'git diff --output=changes.txt',
    },
    {
      command: 'git checkout main',
    },
    {
      command: 'git push',
    },
    {
      command: 'rm -rf node_modules',
    },
    {
      command: 'export PATH=/tmp/bin:$PATH && npm run check',
    },
  ])('refuses $command', ({ command }) => {
    const admission = requireAdmittedVerifierCommand(command);

    assertFailure(
      admission,
      CommandRefused.make({
        command,
        message: `${VERIFIER_COMMANDS_TEXT} Blocked: ${command}`,
      }),
    );
  });

  it('names every command it admits, and the flag it bans, in the text a refusal shows', () => {
    assert.strictEqual(VERIFIER_COMMANDS_TEXT, 'The verifier only runs: npm run check|lint|typecheck|test|fmt:check|boundaries; git status|diff|log|show, without --output; node -v.');

    Array.forEach(VERIFIER_COMMANDS, ({ description }) => {
      assert.include(VERIFIER_COMMANDS_TEXT, description);
    });
  });
});
