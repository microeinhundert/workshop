import { assert, describe, it } from '@effect/vitest';
import { Array, Function, Option, Result } from 'effect';

import { modulePaths } from '#src/features/package-manager/model/package-manager-layout.ts';
import { type ManagerFacts, packageManagerOf, requirePackageManager } from '#src/features/package-manager/model/package-manager.ts';

/**
 * What a folder of the fixture tells: its `packageManager` field and lockfiles.
 */
const factsOf = (field: Option.Option<string>, lockfiles: readonly string[]): Option.Option<ManagerFacts> => {
  return Option.some({
    field,
    folder: '/repo',
    lockfiles,
  });
};

/**
 * The manager's name the facts give, or the tag of the failure.
 */
const outcome = (facts: Option.Option<ManagerFacts>, override: Option.Option<'bun' | 'npm' | 'pnpm'> = Option.none()) => {
  return Result.match(requirePackageManager(facts, override), {
    onFailure: (failure) => {
      return failure._tag;
    },
    onSuccess: (manager) => {
      return manager.name;
    },
  });
};

describe('requirePackageManager', () => {
  it.each([
    {
      expected: 'npm',
      lockfiles: ['package-lock.json'],
    },
    {
      expected: 'pnpm',
      lockfiles: ['pnpm-lock.yaml'],
    },
    {
      expected: 'bun',
      lockfiles: ['bun.lock'],
    },
    {
      expected: 'bun',
      lockfiles: ['bun.lockb'],
    },
    {
      expected: 'bun',
      lockfiles: ['bun.lock', 'bun.lockb'],
    },
    {
      expected: 'PackageManagerUnsupported',
      lockfiles: ['yarn.lock'],
    },
    {
      expected: 'PackageManagerConflict',
      lockfiles: ['package-lock.json', 'pnpm-lock.yaml'],
    },
  ])('names $expected from the lockfiles $lockfiles', ({ expected, lockfiles }) => {
    assert.strictEqual(outcome(factsOf(Option.none(), lockfiles)), expected);
  });

  it('reads the packageManager field up to its @, before any lockfile', () => {
    assert.deepStrictEqual([outcome(factsOf(Option.some('pnpm@9.12.0+sha512.abc'), ['package-lock.json'])), outcome(factsOf(Option.some('bun@1.2.0'), [])), outcome(factsOf(Option.some('yarn@4.5.0'), []))], ['pnpm', 'bun', 'PackageManagerUnsupported']);
  });

  it('takes the configuration’s packageManager over every field and lockfile, conflicting ones included', () => {
    assert.strictEqual(outcome(factsOf(Option.some('yarn@4.5.0'), ['package-lock.json', 'pnpm-lock.yaml']), Option.some('bun')), 'bun');
  });

  it('names npm where no folder tells', () => {
    assert.strictEqual(outcome(Option.none()), 'npm');
  });

  it('names the lockfiles of a conflict and how to clear it', () => {
    const failure = Result.getFailure(requirePackageManager(factsOf(Option.none(), ['package-lock.json', 'pnpm-lock.yaml']), Option.none()));

    assert.deepStrictEqual(
      Option.map(failure, ({ fix, message }) => {
        return [message, fix];
      }),
      Option.some([
        '/repo holds the lockfiles of several package managers (package-lock.json, pnpm-lock.yaml), so harness-kit cannot tell which one the project uses.',
        'Remove the lockfiles of the managers the project does not use, or name its manager in the `packageManager` field of /repo/package.json (`"packageManager": "pnpm@9.12.0"`) or of the harness configuration.',
      ]),
    );
  });

  it('gives each manager its install command, program runner and store prune', () => {
    const managers = [packageManagerOf('npm'), packageManagerOf('pnpm'), packageManagerOf('bun')];

    assert.deepStrictEqual(
      Array.map(managers, ({ exec, install, storePrune }) => {
        return [install, exec, Option.getOrElse(storePrune, Function.constant(''))];
      }),
      [
        ['npm ci', 'npx', ''],
        ['pnpm install --frozen-lockfile', 'pnpm exec', 'pnpm store prune'],
        ['bun install --frozen-lockfile', 'bunx', 'bun pm cache rm'],
      ],
    );
  });

  it('looks a node_modules path up in each module folder of the manager, and any other path as it is', () => {
    assert.deepStrictEqual(
      [modulePaths(packageManagerOf('pnpm'), 'node_modules/.bin/prettier'), modulePaths(packageManagerOf('npm'), 'node_modules/.bin/prettier'), modulePaths(packageManagerOf('pnpm'), 'bin/fmt')],
      [['node_modules/.bin/prettier', 'node_modules/.pnpm/node_modules/.bin/prettier'], ['node_modules/.bin/prettier'], ['bin/fmt']],
    );
  });
});
