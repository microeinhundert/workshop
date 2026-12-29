import { assert, describe, it } from '@effect/vitest';
import { Array } from 'effect';

import { convertCommands, PACKAGE_MANAGER_TABS } from '#src/shared/model/package-managers.ts';

describe('package manager tabs', () => {
  it('turn npm commands into pnpm and bun ones that run the installed command line', () => {
    const npm = 'npm install --save-dev @scope/tool\nnpx tool --version\nnpm ci\nnpm run lint';

    assert.strictEqual(convertCommands(npm, 'pnpm'), 'pnpm add --save-dev @scope/tool\npnpm exec tool --version\npnpm install --frozen-lockfile\npnpm run lint');
    assert.strictEqual(convertCommands(npm, 'bun'), 'bun add --dev @scope/tool\nbunx tool --version\nbun install --frozen-lockfile\nbun run lint');
  });

  it('keep the version an install command pins in every tab', () => {
    const shown = Array.map(PACKAGE_MANAGER_TABS, (tab) => {
      return tab.command('npm install --save-dev @scope/tool@1.4.2');
    });

    assert.deepStrictEqual(shown, ['npm install --save-dev @scope/tool@1.4.2', 'pnpm add --save-dev @scope/tool@1.4.2', 'bun add --dev @scope/tool@1.4.2']);
  });

  it('leave a tab out rather than show a line it cannot convert', () => {
    assert.isUndefined(convertCommands('npx tool settings sync\nnpm publish', 'pnpm'));
  });

  it('show npm as written, then pnpm and bun, and never yarn, which the kit refuses to run under', () => {
    const shown = Array.map(PACKAGE_MANAGER_TABS, (tab) => {
      return [tab.name, tab.command('npx tool settings sync')];
    });

    assert.deepStrictEqual(shown, [
      ['npm', 'npx tool settings sync'],
      ['pnpm', 'pnpm exec tool settings sync'],
      ['bun', 'bunx tool settings sync'],
    ]);
  });
});
