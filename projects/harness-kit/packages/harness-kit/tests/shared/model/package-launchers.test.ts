import { assert, describe, it } from '@effect/vitest';
import { Array, Option, String } from 'effect';

import { launchedCommand } from '#src/shared/model/package-launchers.ts';

describe('launchedCommand', () => {
  it.each([
    {
      expected: Option.some('prettier --write a.ts'),
      line: 'npx -y prettier --write a.ts',
    },
    {
      expected: Option.some('prettier --write a.ts'),
      line: 'npm exec -- prettier --write a.ts',
    },
    {
      expected: Option.some('prettier a.ts'),
      line: 'pnpm exec prettier a.ts',
    },
    {
      expected: Option.some('create-vite app'),
      line: 'pnpm dlx -p create-vite create-vite app',
    },
    {
      expected: Option.some('prettier'),
      line: 'bunx --bun prettier',
    },
    {
      expected: Option.some('prettier'),
      line: 'bun x prettier',
    },
    {
      expected: Option.none(),
      line: 'pnpm install',
    },
    {
      expected: Option.none(),
      line: 'npx --yes',
    },
    {
      expected: Option.none(),
      line: 'bun run x',
    },
  ])('reads $line', ({ expected, line }) => {
    assert.deepStrictEqual(Option.map(launchedCommand(String.split(line, ' ')), Array.join(' ')), expected);
  });
});
