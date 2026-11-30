import { assert, layer } from '@effect/vitest';
import { temporaryDirectory } from '@studio/test-kit/shared/lib/temporary-files.ts';
import { Array, Effect, pipe, type Schema, String } from 'effect';

import { packageManagerTables } from '#src/features/command/model/command-presets.ts';
import { decisionText, screen, screenTags } from '#tests/helpers/command-screening.ts';
import { SESSION_STATE_LAYER } from '#tests/helpers/session-state.ts';

/**
 * The package-manager enforcement of a repository that uses pnpm.
 */
const PNPM_ONLY: Schema.JsonObject = {
  packageManager: 'pnpm',
  preset: 'package-manager',
};

/**
 * Two neighbouring repositories, `repo` (the session's, with an app folder and a linked worktree `repo-wt`) and
 * `sibling`, each with its own `.git`.
 */
const checkouts = temporaryDirectory({
  'repo-wt/.git': 'gitdir: ../repo/.git/worktrees/repo-wt\n',
  'repo/.git/HEAD': 'ref: refs/heads/main\n',
  'repo/.git/worktrees/repo-wt/commondir': '../..\n',
  'repo/.git/worktrees/repo-wt/HEAD': 'ref: refs/heads/feature\n',
  'repo/apps/web/package.json': {
    name: 'web',
  },
  'sibling/.git/HEAD': 'ref: refs/heads/main\n',
  'sibling/package.json': {
    name: 'sibling',
  },
});

/**
 * The tags of the Decisions for each line, run in the given folder of the checkouts, in a session of `repo`.
 */
const tagsIn = Effect.fnUntraced(function* (folder: string, lines: readonly string[]) {
  const root = yield* checkouts;

  return yield* screenTags(PNPM_ONLY, lines, {
    cwd: `${root}/${folder}`,
    environment: {
      CLAUDE_PROJECT_DIR: `${root}/repo`,
    },
    root: `${root}/repo`,
  });
});

layer(SESSION_STATE_LAYER)('The package-manager preset', (it) => {
  it.effect('takes the repository’s own manager and refuses the install commands of every other one', () => {
    return Effect.sync(() => {
      const tools = Array.map(packageManagerTables('pnpm'), ({ tool }) => {
        return tool;
      });

      assert.deepStrictEqual(tools, ['bun', 'npm', 'yarn']);
    });
  });

  it.effect('denies npm install, nvm use && npm install, and npx shadcn add button with an npx entry', () => {
    return Effect.gen(function* () {
      const tags = yield* tagsIn('repo', ['npm install', 'nvm use && npm install', 'yarn add left-pad', 'bun add left-pad']);

      const shadcn = yield* screen(
        {
          deny: ['shadcn'],
          tool: 'npx',
        },
        'npx shadcn add button',
      );

      assert.deepStrictEqual([...tags, shadcn._tag], ['Deny', 'Deny', 'Deny', 'Deny', 'Deny']);
    });
  });

  it.effect('passes in a sibling checkout: npm ci with the cwd there, cd sibling && npm ci, npm --prefix sibling ci', () => {
    return Effect.gen(function* () {
      const inSibling = yield* tagsIn('sibling', ['npm ci']);
      const fromRepo = yield* tagsIn('repo', ['cd ../sibling && npm ci', 'npm --prefix ../sibling ci']);

      assert.deepStrictEqual([...inSibling, ...fromRepo], ['Allow', 'Allow', 'Allow']);
    });
  });

  it.effect('denies npm ci in the repository, cd into it from the sibling, and a cd that comes after npm', () => {
    return Effect.gen(function* () {
      const inRepo = yield* tagsIn('repo', ['npm ci', 'npm install; cd ../sibling', 'npm ci && cd ../sibling']);
      const fromSibling = yield* tagsIn('sibling', ['cd ../repo/apps/web && npm install']);

      assert.deepStrictEqual([...inRepo, ...fromSibling], ['Deny', 'Deny', 'Deny', 'Deny']);
    });
  });

  it.effect('passes a chain of plain cds joined by && or ;: cd sibling && npm install, cd sibling; npm install, cd repo && cd sibling && npm install', () => {
    return Effect.gen(function* () {
      const tags = yield* tagsIn('repo', ['cd ../sibling && npm install', 'cd ../sibling; npm install', 'cd ../repo && cd ../sibling && npm install']);

      assert.deepStrictEqual(tags, ['Allow', 'Allow', 'Allow']);
    });
  });

  it.effect('keeps spoofed cds blocked: multibyte prose, a subshell, a cd after false &&, after ||, in a pipe, in the background, a quoted --prefix', () => {
    return Effect.gen(function* () {
      const tags = yield* tagsIn('repo', [
        `echo ${pipe('é', String.repeat(60))}; npm install; cd ../sibling`,
        '(cd ../sibling && true); npm install',
        'false && cd ../sibling; npm install',
        'cd ../sibling || true; npm install',
        'cd ../sibling | cat; npm install',
        'cd ../sibling & npm install',
        'echo --prefix ../sibling; npm install',
      ]);

      assert.deepStrictEqual(Array.dedupe(tags), ['Deny']);
    });
  });

  it.effect('keeps multi forms blocked when one npm runs in the repository', () => {
    return Effect.gen(function* () {
      const tags = yield* tagsIn('repo', [
        'cd ../sibling && npm install && cd ../repo && npm install',
        'npm install --prefix ../sibling && npm install',
        'cd ../sibling && npm install;cd ../repo;npm install',
        'npm \\\ninstall',
        'cd ../sibling\nnpm install',
        'cd ../sibling && npm run build && npm install',
        '(cd ../sibling && npm install)',
      ]);

      assert.deepStrictEqual(tags, ['Deny', 'Deny', 'Deny', 'Deny', 'Deny', 'Deny', 'Deny']);
    });
  });

  it.effect('denies a bare yarn, which installs, also with options, and allows yarn running a script', () => {
    return Effect.gen(function* () {
      const tags = yield* tagsIn('repo', ['yarn', 'yarn --frozen-lockfile', 'yarn test']);

      assert.deepStrictEqual(tags, ['Deny', 'Deny', 'Allow']);
    });
  });

  it.effect('passes cd sibling && npm install && npm ci, git status and pnpm install', () => {
    return Effect.gen(function* () {
      const tags = yield* tagsIn('repo', ['cd ../sibling && npm install && npm ci', 'git status', 'pnpm install']);

      assert.deepStrictEqual(tags, ['Allow', 'Allow', 'Allow']);
    });
  });

  it.effect('counts a worktree of the same repository as the repository', () => {
    return Effect.gen(function* () {
      const tags = yield* tagsIn('repo', ['cd ../repo-wt && npm install']);

      assert.deepStrictEqual(tags, ['Deny']);
    });
  });

  it.effect('tells the agent which package manager the repository uses', () => {
    return Effect.gen(function* () {
      const root = yield* checkouts;

      const decision = yield* screen(PNPM_ONLY, 'npm install left-pad', {
        cwd: `${root}/repo`,
      });

      assert.include(decisionText(decision), 'Fix: This repository uses pnpm: run the command with pnpm instead.');
    });
  });

  it.effect('refuses the preset without the repository’s manager', () => {
    return Effect.gen(function* () {
      const failure = yield* Effect.flip(
        screen(
          {
            preset: 'package-manager',
          },
          'npm install',
        ),
      );

      assert.include(failure.message, 'packageManager');
    });
  });
});
