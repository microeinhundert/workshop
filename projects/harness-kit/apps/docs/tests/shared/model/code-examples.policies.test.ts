import { NodeServices } from '@effect/platform-node';
import { layer } from '@effect/vitest';

import { FAILING_CLANG_TIDY, FAILING_ESLINT, FAILING_NPM, FAILING_TSC, UNCONFIGURED_ESLINT } from '#tests/helpers/example-programs.ts';
import { assertSession, type ExampleSession, SESSION_TIMEOUT } from '#tests/helpers/example-session.ts';
import { bash, command, edited, ranBash, showing, type Step, stop, withOptions, write } from '#tests/helpers/example-steps.ts';

/**
 * A stream edit an agent makes through Bash.
 */
const SED_EDIT = "sed -i 's/1/2/' src/cart.ts";

/**
 * A command line whose script may have changed a file.
 */
const FORMAT_AND_CHECK = 'npx vp fmt src && node check.mjs';

/**
 * The agent ending its turn after it changed `src/cart.ts` to the given text.
 */
const stopAfter = (text: string): Step => {
  return withOptions(stop(), {
    writes: {
      'src/cart.ts': text,
    },
  });
};

/**
 * The sessions whose output the pages of Guard the work show.
 */
const SESSIONS: readonly ExampleSession[] = [
  {
    config: 'policies/permissions/git.config.ts',
    name: 'permissions: a sync that drops a rule nobody configured, and a check after the configuration changed',
    steps: [
      showing(
        withOptions(command('settings', 'sync'), {
          writes: {
            '.claude/settings.json': '{ "permissions": { "allow": ["Bash(npm test)"], "deny": ["Bash(rm -rf *)"] } }\n',
          },
        }),
        'policies/permissions/sync.txt',
      ),
      showing(
        withOptions(command('settings', 'check'), {
          config: 'policies/permissions/sandbox.config.ts',
        }),
        'policies/permissions/drift.txt',
        2,
      ),
    ],
  },
  {
    config: 'policies/formatting/prettier.config.ts',
    name: 'formatting: a formatter that is not installed',
    steps: [showing(edited('src/cart.ts'), 'policies/formatting/missing.txt')],
    tracked: {
      'package-lock.json': '{}\n',
      'src/cart.ts': 'const total=1\n',
    },
  },
  {
    config: 'policies/formatting/prettier.config.ts',
    ignored: {
      'node_modules/.bin/prettier': '#!/bin/sh\necho "[error] src/cart.ts: SyntaxError: Expression expected. (1:13)" >&2\nexit 2\n',
    },
    name: 'formatting: a formatter that fails',
    steps: [showing(edited('src/cart.ts'), 'policies/formatting/failed.txt')],
    tracked: {
      'src/cart.ts': 'const total=\n',
    },
  },
  {
    config: 'policies/new-files/migrations.config.ts',
    name: 'new files: a migration with an impossible timestamp, and one dated far from now',
    steps: [showing(write('db/migrate/20250230120000_add_orders.rb'), 'policies/new-files/refusal.txt', 2), showing(write('db/migrate/20250228120000_add_orders.rb'), 'policies/new-files/far.txt', 2)],
  },
  {
    config: 'policies/new-files/shell-edits.config.ts',
    name: 'new files: an edit through sed',
    steps: [
      bash(SED_EDIT),
      showing(
        withOptions(ranBash(SED_EDIT), {
          writes: {
            'src/cart.ts': 'export const total = 2;\n',
          },
        }),
        'policies/new-files/shell-edit.txt',
      ),
    ],
    tracked: {
      'src/cart.ts': 'export const total = 1;\n',
    },
  },
  {
    config: 'policies/new-files/shell-edits.config.ts',
    name: 'new files: an edit a script may have made',
    steps: [
      bash(FORMAT_AND_CHECK),
      showing(
        withOptions(ranBash(FORMAT_AND_CHECK), {
          writes: {
            'src/cart.ts': 'export const total = 2;\n',
          },
        }),
        'policies/new-files/shell-edit-guess.txt',
      ),
    ],
    tracked: {
      'src/cart.ts': 'export const total = 1;\n',
    },
  },
  {
    config: 'policies/linting/preset.config.ts',
    ignored: {
      'node_modules/.bin/eslint': FAILING_ESLINT,
      'node_modules/.bin/tsc': FAILING_TSC,
    },
    name: 'linting: findings of two linters',
    steps: [edited('src/cart.ts'), showing(stopAfter('const total: number = "3";\n'), 'policies/linting/findings.txt')],
    tracked: {
      'tsconfig.json': '{}\n',
    },
  },
  {
    config: 'policies/linting/preset.config.ts',
    name: 'linting: a linter that is not installed',
    steps: [edited('src/cart.ts'), showing(stopAfter('const total = 1;\n'), 'policies/linting/missing.txt')],
    tracked: {
      'package-lock.json': '{}\n',
    },
  },
  {
    config: 'policies/linting/preset.config.ts',
    ignored: {
      'node_modules/.bin/eslint': UNCONFIGURED_ESLINT,
    },
    name: 'linting: a linter that cannot run',
    steps: [edited('src/cart.ts'), showing(stopAfter('const total = 1;\n'), 'policies/linting/cannot-run.txt')],
  },
  {
    config: 'policies/linting/clang-tidy.config.ts',
    ignored: {
      'node_modules/.bin/clang-tidy': FAILING_CLANG_TIDY,
    },
    name: 'linting: findings of clang-tidy',
    steps: [
      edited('src/cart.cpp'),
      showing(
        withOptions(stop(), {
          writes: {
            'src/cart.cpp': '#include "cart.h"\n',
          },
        }),
        'policies/linting/clang-tidy.txt',
      ),
    ],
    tracked: {
      '.clang-tidy': "Checks: '-*,modernize-use-nullptr'\n",
    },
  },
  {
    config: 'policies/stop-checks/tests.config.ts',
    ignored: {
      'node_modules/.bin/npm': FAILING_NPM,
    },
    name: 'stop checks: tests that keep failing until the check gives up',
    steps: [
      edited('src/cart.ts'),
      showing(stopAfter('export const total = 3;\n'), 'policies/stop-checks/failed.txt'),
      stopAfter('export const total = 4;\n'),
      stopAfter('export const total = 6;\n'),
      showing(stopAfter('export const total = 7;\n'), 'policies/stop-checks/gives-up.txt'),
    ],
  },
  {
    config: 'policies/stop-checks/saved.config.ts',
    name: 'stop checks: changes that are not committed',
    steps: [
      edited('README.md'),
      edited('docs/setup.md'),
      showing(
        withOptions(stop(), {
          writes: {
            'docs/setup.md': '# Setup\n',
            'README.md': '# Shop\n',
          },
        }),
        'policies/stop-checks/not-saved.txt',
      ),
    ],
  },
];

layer(NodeServices.layer, {
  excludeTestServices: true,
})('What the pages on permissions, edits and stop checks show', (it) => {
  it.effect.each(SESSIONS)('$name', assertSession, SESSION_TIMEOUT);
});
