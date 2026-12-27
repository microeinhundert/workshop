import { assert, layer } from '@effect/vitest';
import { unindent } from '@microeinhundert/effect-kit';
import type { FileTree } from '@microeinhundert/test-kit';
import { Array, Effect } from 'effect';

import { GIT_SCENARIO_TIMEOUT } from '#tests/helpers/git-repositories.ts';
import { presetStop } from '#tests/helpers/preset-linting.ts';
import { SESSION_STATE_LAYER } from '#tests/helpers/session-state.ts';

/**
 * The entries of a project that lints Ruby with either tool, whichever it configures.
 */
const RUBY_LINTERS = [
  {
    preset: 'standardrb',
  },
  {
    preset: 'rubocop',
  },
];

/**
 * Changed files, of which the Ruby tools take all but the template and the document.
 */
const CHANGED: FileTree = {
  'app/user.erb': '',
  'app/user.rb': '',
  'config.ru': '',
  Gemfile: '',
  'lib/tasks/seed.rake': '',
  Rakefile: '',
  'README.md': '',
  'user.gemspec': '',
};

/**
 * The changed files the Ruby tools take, as a stand-in program records them.
 */
const TAKEN = '[Gemfile] [Rakefile] [app/user.rb] [config.ru] [lib/tasks/seed.rake] [user.gemspec]';

/**
 * Every program a Ruby project may have.
 */
const PROGRAMS = ['bundle', 'rubocop', 'standardrb'];

layer(SESSION_STATE_LAYER)('lint-on-stop for Ruby', (it) => {
  it.effect(
    'the rubocop preset lints the changed Ruby files and leaves alone those the project excludes, where any of the files RuboCop reads its configuration from is',
    () => {
      return Effect.gen(function* () {
        const outcomes = yield* Effect.forEach(
          ['.rubocop.yml', '.config/.rubocop.yml', '.config/rubocop/config.yml'],
          (marker) => {
            return presetStop(RUBY_LINTERS, {
              changed: CHANGED,
              files: {
                [marker]: 'AllCops: {}\n',
              },
              programs: PROGRAMS,
            });
          },
          {
            concurrency: 1,
          },
        );

        const calls = Array.map(outcomes, (outcome) => {
          return outcome.calls;
        });

        const expected = Array.map(outcomes, ({ root }) => {
          return [`rubocop in ${root}: [--force-exclusion] ${TAKEN}`];
        });

        assert.deepStrictEqual(calls, expected);
      });
    },
    GIT_SCENARIO_TIMEOUT,
  );

  it.effect(
    'the standardrb preset lints the changed Ruby files where .standard.yml is, corrects none though the project asks for it, and leaves alone those the project ignores',
    () => {
      return Effect.gen(function* () {
        const outcome = yield* presetStop(RUBY_LINTERS, {
          changed: CHANGED,
          files: {
            '.standard.yml': 'fix: true\n',
          },
          programs: PROGRAMS,
        });

        assert.deepStrictEqual(outcome.calls, [`standardrb in ${outcome.root}: [--no-fix] [--force-exclusion] ${TAKEN}`]);
      });
    },
    GIT_SCENARIO_TIMEOUT,
  );

  it.effect(
    'both Ruby presets run behind bundle exec where a Gemfile.lock is',
    () => {
      return Effect.gen(function* () {
        const { calls, root } = yield* presetStop(RUBY_LINTERS, {
          changed: {
            'app/user.rb': '',
          },
          files: {
            '.rubocop.yml': 'AllCops: {}\n',
            '.standard.yml': 'ruby_version: 3.3\n',
            'Gemfile.lock': 'GEM\n',
          },
          programs: PROGRAMS,
        });

        assert.deepStrictEqual(calls, [`bundle in ${root}: [exec] [standardrb] [--no-fix] [--force-exclusion] [app/user.rb]`, `bundle in ${root}: [exec] [rubocop] [--force-exclusion] [app/user.rb]`]);
      });
    },
    GIT_SCENARIO_TIMEOUT,
  );

  it.effect(
    'neither Ruby preset runs in a project that configures neither tool, and standardrb does where an entry names a file the project has',
    () => {
      return Effect.gen(function* () {
        const project = {
          changed: {
            'app/user.rb': '',
          },
          files: {
            Gemfile: "gem 'standard'\n",
          },
          programs: PROGRAMS,
        };

        const neither = yield* presetStop(RUBY_LINTERS, project);

        const named = yield* presetStop(
          [
            {
              preset: 'standardrb',
              whenFile: 'Gemfile',
            },
          ],
          project,
        );

        assert.deepStrictEqual([neither.blocked, neither.calls], ['', []]);
        assert.deepStrictEqual(named.calls, [`standardrb in ${named.root}: [--no-fix] [--force-exclusion] [app/user.rb]`]);
      });
    },
    GIT_SCENARIO_TIMEOUT,
  );

  it.effect(
    'a missing Ruby tool blocks the stop with how to install it',
    () => {
      return Effect.gen(function* () {
        const { blocked, root } = yield* presetStop(RUBY_LINTERS, {
          changed: {
            'app/user.rb': '',
          },
          files: {
            '.rubocop.yml': 'AllCops: {}\n',
            '.standard.yml': 'ruby_version: 3.3\n',
          },
        });

        assert.strictEqual(
          blocked,
          unindent`
            standardrb is not on PATH and the folder has no Gemfile.lock, so the changed files it takes were not linted; add standard to the Gemfile and run \`bundle install\`, or \`gem install standard\`.

            rubocop is not on PATH and the folder has no Gemfile.lock, so the changed files it takes were not linted; add rubocop to the Gemfile and run \`bundle install\`, or \`gem install rubocop\`.
            Fix: Make every linter run in ${root}, then end the turn again, which lints the changed files again.
          `,
        );
      });
    },
    GIT_SCENARIO_TIMEOUT,
  );
});
