import { assert, layer } from '@effect/vitest';
import type { FileTree } from '@microeinhundert/test-kit';
import { Array, Effect, Option } from 'effect';

import { afterEdit, formatConfig } from '#tests/helpers/format-project.ts';
import { SESSION_STATE_LAYER } from '#tests/helpers/session-state.ts';

/**
 * A configuration that formats Ruby with Standard where it is configured, else with RuboCop.
 */
const RUBY_CONFIG = formatConfig([
  {
    preset: 'standardrb',
  },
  {
    preset: 'rubocop',
  },
]);

/**
 * The model the cases edit.
 */
const MODEL = 'app/models/user.rb';

/**
 * The hint of a missing Standard.
 */
const STANDARD_HINT = 'add standard to the Gemfile and run `bundle install`, or `gem install standard`.';

/**
 * The files of a Ruby repository, with the given configuration files beside its model and README.
 */
const rubyFiles = (files: FileTree): FileTree => {
  return {
    [MODEL]: 'class User; end\n',
    'README.md': '# App\n',
    ...files,
  };
};

layer(SESSION_STATE_LAYER)('format-on-edit for Ruby', (it) => {
  it.effect('a Standard repository with a Gemfile.lock runs bundle exec standardrb --fix on the edited file', () => {
    return Effect.gen(function* () {
      const files = rubyFiles({
        '.standard.yml': 'ruby_version: 3.3\n',
        'Gemfile.lock': 'GEM\n',
      });

      const outcome = yield* afterEdit(
        RUBY_CONFIG,
        {
          files,
          onPath: ['bundle', 'standardrb', 'rubocop'],
        },
        MODEL,
      );

      assert.deepStrictEqual(outcome.calls, [`bundle in ${outcome.root}: exec standardrb --fix --force-exclusion ${outcome.root}/${MODEL}`]);
      assert.deepStrictEqual(outcome.stderr, []);
      assert.isTrue(Option.isNone(outcome.verdict.denial));
    });
  });

  it.effect('a RuboCop repository without a lockfile runs rubocop --autocorrect, and standardrb never runs', () => {
    return Effect.gen(function* () {
      const files = rubyFiles({
        '.rubocop.yml': 'AllCops: {}\n',
      });

      const outcome = yield* afterEdit(
        RUBY_CONFIG,
        {
          files,
          onPath: ['bundle', 'standardrb', 'rubocop'],
        },
        MODEL,
      );

      assert.deepStrictEqual(outcome.calls, [`rubocop in ${outcome.root}: --autocorrect --force-exclusion ${outcome.root}/${MODEL}`]);
      assert.deepStrictEqual(outcome.stderr, []);
    });
  });

  it.effect('a RuboCop repository that keeps its configuration below .config runs rubocop too', () => {
    return Effect.gen(function* () {
      const outcomes = yield* Effect.forEach(
        ['.config/.rubocop.yml', '.config/rubocop/config.yml'],
        (marker) => {
          return afterEdit(
            RUBY_CONFIG,
            {
              files: rubyFiles({
                [marker]: 'AllCops: {}\n',
              }),
              onPath: ['rubocop'],
            },
            MODEL,
          );
        },
        {
          concurrency: 1,
        },
      );

      const calls = Array.map(outcomes, (outcome) => {
        return outcome.calls;
      });

      const expected = Array.map(outcomes, ({ root }) => {
        return [`rubocop in ${root}: --autocorrect --force-exclusion ${root}/${MODEL}`];
      });

      assert.deepStrictEqual(calls, expected);
    });
  });

  it.effect('a repository with neither formatter configured runs nothing and writes nothing', () => {
    return Effect.gen(function* () {
      const outcome = yield* afterEdit(
        RUBY_CONFIG,
        {
          files: rubyFiles({}),
          onPath: ['standardrb', 'rubocop'],
        },
        MODEL,
      );

      assert.deepStrictEqual([outcome.calls, outcome.stderr], [[], []]);
    });
  });

  it.effect('a file no formatter glob takes, such as README.md in a Ruby repository, is left alone', () => {
    return Effect.gen(function* () {
      const files = rubyFiles({
        '.standard.yml': '',
      });

      const outcome = yield* afterEdit(
        RUBY_CONFIG,
        {
          files,
          onPath: ['standardrb'],
        },
        'README.md',
      );

      assert.deepStrictEqual([outcome.calls, outcome.stderr], [[], []]);
    });
  });

  it.effect('a Gemfile.lock without bundle on PATH notes that bundle is not on PATH and runs nothing', () => {
    return Effect.gen(function* () {
      const files = rubyFiles({
        '.standard.yml': '',
        'Gemfile.lock': 'GEM\n',
      });

      const outcome = yield* afterEdit(
        RUBY_CONFIG,
        {
          files,
          onPath: ['standardrb'],
        },
        MODEL,
      );

      assert.deepStrictEqual(outcome.calls, []);
      assert.deepStrictEqual(outcome.verdict.context, Option.some(`format-on-edit: bundle is not on PATH, so the edited file was not formatted; ${STANDARD_HINT}`));
    });
  });

  it.effect('no lockfile and no standardrb on PATH notes that standardrb is not on PATH', () => {
    return Effect.gen(function* () {
      const files = rubyFiles({
        '.standard.yml': '',
      });

      const outcome = yield* afterEdit(
        RUBY_CONFIG,
        {
          files,
          onPath: ['bundle'],
        },
        MODEL,
      );

      assert.deepStrictEqual(outcome.calls, []);
      assert.deepStrictEqual(outcome.verdict.context, Option.some(`format-on-edit: standardrb is not on PATH and the folder has no Gemfile.lock, so the edited file was not formatted; ${STANDARD_HINT}`));
    });
  });
});
