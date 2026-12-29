import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { Array, Effect } from 'effect';

import { LANDING_DEMO } from '#src/shared/model/landing-demo.ts';
import { exampleText } from '#tests/helpers/example-files.ts';
import { assertSession, type ExampleSession, SESSION_TIMEOUT } from '#tests/helpers/example-session.ts';
import { bash, command, edited, explain, hook, LOG, prompt, showing, START, stop, withOptions, write } from '#tests/helpers/example-steps.ts';

/**
 * The migration with an impossible date that the first pages have an agent make.
 */
const TOUCH_MIGRATION = 'touch db/migrate/20250230120000_add_orders.rb';

/**
 * Where a repository has the central configuration of its team installed.
 */
const CENTRAL = 'node_modules/@acme/harness/central.config.mjs';

/**
 * The sessions whose output the pages show that are about no single Policy.
 */
const SESSIONS: readonly ExampleSession[] = [
  {
    config: 'getting-started/quick-start.config.ts',
    name: 'getting started: the settings synced and checked, and a call refused',
    steps: [showing(command('settings', 'sync'), 'getting-started/sync.txt'), showing(command('config', 'check'), 'getting-started/check.txt'), showing(bash(TOUCH_MIGRATION), 'getting-started/refusal.txt', 2)],
  },
  {
    config: 'getting-started/quick-start.config.ts',
    name: 'debugging: one call explained, and the log of a session',
    steps: [
      showing(explain(bash(TOUCH_MIGRATION)), 'operate/debugging/explain.txt'),
      withOptions(bash(TOUCH_MIGRATION), {
        environment: {
          HARNESS_KIT_DEBUG: '1',
        },
      }),
      showing(LOG, 'operate/debugging/log.txt'),
    ],
  },
  {
    config: 'policies/new-files/migrations.config.ts',
    examples: {
      'drafts/harness.config.ts': 'policies/permissions/secrets.config.ts',
    },
    name: 'debugging: a draft of the next configuration checked',
    steps: [command('settings', 'sync'), showing(command('config', 'check', '--config', 'drafts/harness.config.ts'), 'operate/debugging/draft.txt', 2)],
  },
  {
    config: 'configuration/file/hint.config.ts',
    name: 'configuration: a fix of your own',
    steps: [showing(write('db/migrate/20250230120000_add_orders.rb'), 'configuration/file/hint.txt', 2)],
  },
  {
    config: 'configuration/file/override.config.ts',
    name: 'configuration: a person lets one call through',
    steps: [
      showing(
        withOptions(write('db/migrate/20250230120000_add_orders.rb'), {
          environment: {
            ALLOW_OLD_MIGRATIONS: '1',
          },
        }),
        'configuration/file/override.txt',
      ),
    ],
  },
  {
    config: 'configuration/share/repository.config.ts',
    examples: {
      [CENTRAL]: 'configuration/share/central.config.mjs',
    },
    name: 'sharing: a repository that extends the central configuration, and one that loosens it',
    steps: [
      command('settings', 'sync'),
      showing(command('config', 'check'), 'configuration/share/check.txt'),
      showing(
        withOptions(command('config', 'check'), {
          config: 'configuration/share/loosened.config.ts',
        }),
        'configuration/share/loosened.txt',
        2,
      ),
    ],
  },
  {
    config: 'getting-started/quick-start.config.ts',
    examples: {
      'acme-guardrails/harness.config.ts': 'configuration/share/plugin.config.ts',
    },
    ignored: {
      'acme-guardrails/.claude-plugin/plugin.json': '{ "name": "acme-guardrails", "version": "1.0.0" }\n',
    },
    name: 'sharing: the hooks of a plugin',
    steps: [showing(command('settings', 'sync', '--plugin', 'acme-guardrails'), 'configuration/share/plugin-sync.txt'), showing(command('config', 'check', '--plugin', 'acme-guardrails'), 'configuration/share/plugin-check.txt')],
  },
  {
    config: 'configuration/gates/gates.config.ts',
    ignored: {
      'node_modules/.bin/npm': '#!/bin/sh\nsleep 0.1\necho "12 tests passed"\n',
    },
    name: 'gates: listed, run and awaited',
    steps: [
      showing(command('gates', 'resolve'), 'configuration/gates/resolve.txt'),
      showing(command('gates', 'resolve', '--json'), 'configuration/gates/resolve-json.txt'),
      showing(command('gate', 'run', '--exclusive', '--timeout', '1800', 'test', '--', 'npm', 'test'), 'configuration/gates/run.txt'),
      showing(command('gate', 'run', 'test', '--', 'sh', '-c', 'exit 3'), 'configuration/gates/failed.txt', 3),
    ],
    tracked: {
      'package.json': '{ "name": "shop", "private": true, "type": "module", "scripts": { "check:translations": "node check.mjs" } }\n',
    },
  },
  {
    config: 'getting-started/quick-start.config.ts',
    name: 'gates: a repository no catalog lists',
    steps: [showing(command('gates', 'resolve'), 'configuration/gates/not-listed.txt', 1)],
  },
  {
    config: 'configuration/complete/complete.config.ts',
    examples: {
      'bin/check-docs': 'configuration/complete/check-docs',
    },
    ignored: {
      'node_modules/.bin/eslint': '#!/bin/sh\nexit 0\n',
      'node_modules/.bin/npm': '#!/bin/sh\nexit 0\n',
    },
    name: 'complete configuration: a command line that changed without its docs',
    steps: [
      START,
      edited('src/cli/export.ts'),
      showing(
        withOptions(stop(), {
          writes: {
            'src/cli/export.ts': 'export const run = 1;\n',
          },
        }),
        'configuration/complete/stop.txt',
      ),
    ],
  },
  {
    config: 'extending/custom-policy/custom-policy.config.ts',
    name: 'your own Policy: a refusal',
    steps: [showing(write('.env'), 'extending/custom-policy/refusal.txt', 2)],
  },
  {
    config: 'extending/custom-policy/prompt-context.config.ts',
    name: 'your own Policy: context beside a prompt',
    steps: [showing(prompt('Prepare the release.'), 'extending/custom-policy/prompt-context.txt')],
  },
  {
    config: 'extending/custom-policy/command-note.config.ts',
    name: 'your own Policy: a note beside a command',
    steps: [showing(bash('cd infra/production && terraform apply'), 'extending/custom-policy/command-note.txt')],
  },
  {
    config: 'extending/custom-policy/failed-command.config.ts',
    name: 'your own Policy: help after a command that failed',
    steps: [
      showing(
        hook('PostToolUseFailure', {
          error: 'Exit code 1\nError: connect ECONNREFUSED 127.0.0.1:5432',
          tool_input: {
            command: 'npm test',
          },
          tool_name: 'Bash',
        }),
        'extending/custom-policy/failed-command.txt',
      ),
    ],
  },
  {
    config: 'extending/external-adapter/external-policy.config.ts',
    examples: {
      'adapters/no-force-push': 'extending/external-adapter/adapters/no-force-push',
    },
    name: 'any language: an external Policy',
    steps: [showing(bash('git push --force origin main'), 'extending/external-adapter/refusal.txt', 2)],
  },
  {
    config: 'extending/external-adapter/external-tracker.config.ts',
    examples: {
      'adapters/tracker': 'extending/external-adapter/adapters/tracker',
    },
    name: 'any language: an external tracker',
    steps: [showing(command('tracker', 'show', 'OPS-1'), 'extending/external-adapter/show.txt')],
  },
  {
    config: 'policies/new-files/migrations.config.ts',
    name: 'troubleshooting: settings that were never synced',
    steps: [showing(command('config', 'check'), 'operate/troubleshooting/not-synced.txt', 2)],
  },
  {
    config: 'getting-started/quick-start.config.ts',
    name: 'troubleshooting: a TypeScript configuration in a CommonJS package',
    steps: [showing(command('config', 'check'), 'operate/troubleshooting/commonjs.txt', 2), showing(prompt('Add a discount to the cart.'), 'operate/troubleshooting/notice.txt')],
    tracked: {
      'package.json': '{ "name": "acme", "private": true, "type": "commonjs" }\n',
    },
  },
  {
    config: 'operate/troubleshooting/removed-option.config.json',
    name: 'troubleshooting: an option a major version removed',
    steps: [showing(command('config', 'check'), 'operate/troubleshooting/removed-option.txt', 2)],
  },
  {
    config: 'operate/troubleshooting/misspelt.config.json',
    name: 'troubleshooting: a misspelt option',
    steps: [showing(command('config', 'check'), 'operate/troubleshooting/misspelt.txt', 2)],
  },
];

layer(NodeServices.layer, {
  excludeTestServices: true,
})('What the pages about no single Policy show', (it) => {
  it.effect.each(SESSIONS)('$name', assertSession, SESSION_TIMEOUT);

  it.effect('is what the demo of the landing page shows too', () => {
    return Effect.gen(function* () {
      const refusal = yield* exampleText('getting-started/refusal.txt');

      assert.strictEqual(LANDING_DEMO.command, TOUCH_MIGRATION);
      assert.strictEqual(`${Array.join(LANDING_DEMO.reply, '\n')}\n`, refusal);
    });
  });
});
