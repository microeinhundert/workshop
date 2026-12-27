import { assert, describe, it } from '@effect/vitest';

import { installCheckStep } from '#src/features/settings/model/npm-install-check.ts';

/**
 * An npm project's install check, as the settings of a checkout name it.
 */
const CHECK = {
  checksInstall: true,
  install: 'npm ci',
  root: '$CLAUDE_PROJECT_DIR',
  rootOption: '--prefix',
};

describe('install check step', () => {
  it('runs the install-record program as an ES module, with no CommonJS require', () => {
    const step = installCheckStep('SessionStart', 'node', CHECK);

    assert.include(step, "node --input-type=module -e '");
    assert.include(step, 'import { readFileSync } from "node:fs";');
    assert.notInclude(step, 'require(');
  });

  it('runs nothing at another event or for settings that ask for no check', () => {
    assert.strictEqual(installCheckStep('PreToolUse', 'node', CHECK), '');
    assert.strictEqual(
      installCheckStep('SessionStart', 'node', {
        ...CHECK,
        checksInstall: false,
      }),
      '',
    );
  });
});
