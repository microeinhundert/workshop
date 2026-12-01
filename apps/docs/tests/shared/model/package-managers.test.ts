import { assert, describe, it } from '@effect/vitest';
import { Array } from 'effect';

import { convertCommands, PACKAGE_MANAGER_TABS } from '#src/shared/model/package-managers.ts';

describe('package manager tabs', () => {
  it('turn npm commands into pnpm and bun ones that run the installed command line', () => {
    const npm = 'npm install --save-dev @microeinhundert/harness-kit\nnpx harness-kit --version\nnpm ci\nnpm run lint';

    assert.strictEqual(convertCommands(npm, 'pnpm'), 'pnpm add --save-dev @microeinhundert/harness-kit\npnpm exec harness-kit --version\npnpm install --frozen-lockfile\npnpm run lint');
    assert.strictEqual(convertCommands(npm, 'bun'), 'bun add --dev @microeinhundert/harness-kit\nbunx harness-kit --version\nbun install --frozen-lockfile\nbun run lint');
  });

  it('leave a tab out rather than show a line it cannot convert', () => {
    assert.isUndefined(convertCommands('npx harness-kit settings sync\nnpm publish', 'pnpm'));
  });

  it('show npm as written, then pnpm and bun, and never yarn, which the kit refuses to run under', () => {
    const shown = Array.map(PACKAGE_MANAGER_TABS, (tab) => {
      return [tab.name, tab.command('npx harness-kit settings sync')];
    });

    assert.deepStrictEqual(shown, [
      ['npm', 'npx harness-kit settings sync'],
      ['pnpm', 'pnpm exec harness-kit settings sync'],
      ['bun', 'bunx harness-kit settings sync'],
    ]);
  });
});
