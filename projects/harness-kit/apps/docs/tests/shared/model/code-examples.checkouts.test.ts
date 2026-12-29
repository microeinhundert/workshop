import { NodeServices } from '@effect/platform-node';
import { layer } from '@effect/vitest';

import { FULL_DISK_DF, OLD_RUBY } from '#tests/helpers/example-programs.ts';
import { assertSession, type ExampleSession, SESSION_TIMEOUT } from '#tests/helpers/example-session.ts';
import { bash, command, from, prompt, showing, START, withOptions } from '#tests/helpers/example-steps.ts';

/**
 * The worktree of the sessions that work in one, as Claude Code lays it out.
 */
const WORKTREE = '.claude/worktrees/cart';

/**
 * The arguments of git that make that worktree.
 */
const ADD_WORKTREE = ['worktree', 'add', '--quiet', '-b', 'feat/shop-150-checkout', WORKTREE];

/**
 * The sessions whose output the pages on worktrees and on a session's start show.
 */
const SESSIONS: readonly ExampleSession[] = [
  {
    config: 'policies/worktrees/main-checkout-commands.config.ts',
    git: [ADD_WORKTREE],
    name: 'worktrees: commands that leave for the main checkout, or for a folder nobody can tell',
    steps: [showing(from(WORKTREE, bash('git -C ../../.. add src/cart.ts')), 'policies/worktrees/main-checkout.txt', 2), showing(from(WORKTREE, bash('cd "$PROJECT" && npm test')), 'policies/worktrees/unknown-folder.txt', 2)],
  },
  {
    config: 'policies/worktrees/checkout.config.ts',
    git: [ADD_WORKTREE, ['commit', '--quiet', '--allow-empty', '--message', 'Add the cart']],
    name: 'worktrees: a worktree behind the main checkout',
    steps: [showing(from(WORKTREE, START), 'policies/worktrees/behind.txt')],
  },
  {
    config: 'policies/worktrees/checkout.config.ts',
    git: [ADD_WORKTREE],
    ignored: {
      'node_modules/@acme/widgets/package.json': '{ "name": "@acme/widgets" }\n',
    },
    name: 'worktrees: a worktree that would load the packages of the main checkout',
    steps: [showing(from(WORKTREE, START), 'policies/worktrees/links.txt')],
    tracked: {
      'package-lock.json': '{}\n',
      'package.json': '{ "name": "acme", "private": true, "type": "module", "workspaces": ["packages/*"] }\n',
      'packages/widgets/package.json': '{ "name": "@acme/widgets" }\n',
    },
  },
  {
    config: 'policies/worktrees/checkout.config.ts',
    ignored: {
      'node_modules/.bin/df': FULL_DISK_DF,
    },
    name: 'worktrees: a disk that is nearly full',
    steps: [showing(START, 'policies/worktrees/disk.txt')],
  },
  {
    config: 'policies/session-start/toolchain.config.ts',
    ignored: {
      'node_modules/.bin/ruby': OLD_RUBY,
    },
    name: 'session start: a tool that is missing, and a Ruby of another version',
    steps: [showing(START, 'policies/session-start/toolchain.txt'), showing(prompt('Add a discount to the cart.'), 'policies/session-start/toolchain-prompt.txt', 2)],
    tracked: {
      '.ruby-version': '3.4.7\n',
    },
  },
  {
    config: 'policies/session-start/codegraph.config.ts',
    ignored: {
      '.codegraph/codegraph.db': '',
      'node_modules/.bin/codegraph': '#!/bin/sh\necho "Synced"\n',
    },
    name: 'session start: a CodeGraph index',
    steps: [showing(START, 'policies/session-start/codegraph.txt')],
  },
  {
    config: 'policies/session-start/plugin-freshness.config.ts',
    name: 'session start: a plugin behind its marketplace',
    steps: [
      showing(
        withOptions(START, {
          writes: {
            '/home/ada/.claude/plugins/installed_plugins.json': '{ "plugins": { "review@acme": [{ "installPath": "/home/ada/.claude/plugins/cache/acme/review/1.4.0", "version": "1.4.0" }] } }\n',
            '/home/ada/.claude/plugins/marketplaces/acme/.claude-plugin/marketplace.json': '{ "plugins": [{ "name": "review", "version": "1.5.0" }] }\n',
          },
        }),
        'policies/session-start/plugin.txt',
      ),
    ],
  },
  {
    config: 'policies/session-start/rules.config.ts',
    name: 'session start: rules that settings sync writes, and one that changed since',
    steps: [
      showing(
        withOptions(command('settings', 'sync'), {
          writes: {
            'team-rules/commits.md': '# Commits\n\nA commit does one thing.\n',
            'team-rules/tests.md': '# Tests\n\nA fix starts with a failing test.\n',
          },
        }),
        'policies/session-start/rules-sync.txt',
      ),
      showing(
        withOptions(command('settings', 'check'), {
          writes: {
            'team-rules/commits.md': '# Commits\n\nA commit does one thing and says why.\n',
          },
        }),
        'policies/session-start/rules-check.txt',
        2,
      ),
    ],
  },
];

layer(NodeServices.layer, {
  excludeTestServices: true,
})('What the pages on worktrees and the start of a session show', (it) => {
  it.effect.each(SESSIONS)('$name', assertSession, SESSION_TIMEOUT);
});
