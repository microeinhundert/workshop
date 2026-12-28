import { assert, layer } from '@effect/vitest';
import { Array, Effect } from 'effect';

import { afterEdit, editedIn, formatConfig, formatOutcome, formatProject } from '#tests/helpers/format-project.ts';
import { SESSION_STATE_LAYER } from '#tests/helpers/session-state.ts';

layer(SESSION_STATE_LAYER)('format-on-edit presets', (it) => {
  it.effect('the Biome, gofmt and Ruff presets run their formatters on the one file', () => {
    return Effect.gen(function* () {
      const config = formatConfig([
        {
          preset: 'gofmt',
        },
        {
          preset: 'ruff',
        },
        {
          preset: 'biome',
        },
        {
          preset: 'oxfmt',
        },
      ]);

      const project = yield* formatProject(config, {
        files: {
          '.oxfmtrc.json': '{}\n',
          'biome.json': '{}\n',
          'main.go': '',
          'site/app.ts': '',
          'tool.py': '',
        },
        inRepository: ['node_modules/.bin/biome', 'node_modules/.bin/oxfmt'],
        onPath: ['gofmt', 'ruff'],
      });

      yield* formatOutcome(project, editedIn(project.root, 'main.go'));
      yield* formatOutcome(project, editedIn(project.root, 'tool.py'));

      const outcome = yield* formatOutcome(project, editedIn(project.root, 'site/app.ts'));

      assert.deepStrictEqual(outcome.calls, [
        `gofmt in ${project.root}: -w ${project.root}/main.go`,
        `ruff in ${project.root}: format --force-exclude ${project.root}/tool.py`,
        `biome in ${project.root}: format --write --files-ignore-unknown=true --no-errors-on-unmatched ${project.root}/site/app.ts`,
      ]);
    });
  });

  it.effect('the Biome preset runs where any of the files Biome reads its configuration from is', () => {
    return Effect.gen(function* () {
      const config = formatConfig([
        {
          preset: 'biome',
        },
      ]);

      const outcomes = yield* Effect.forEach(
        ['biome.jsonc', '.biome.json', '.biome.jsonc'],
        (marker) => {
          return afterEdit(
            config,
            {
              files: {
                'app.ts': '',
                [marker]: '{}\n',
              },
              inRepository: ['node_modules/.bin/biome'],
            },
            'app.ts',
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
        return [`biome in ${root}: format --write --files-ignore-unknown=true --no-errors-on-unmatched ${root}/app.ts`];
      });

      assert.deepStrictEqual(calls, expected);
    });
  });

  it.effect('the oxfmt preset runs where Biome is not configured', () => {
    return Effect.gen(function* () {
      const config = formatConfig([
        {
          preset: 'biome',
        },
        {
          preset: 'oxfmt',
        },
      ]);

      const outcome = yield* afterEdit(
        config,
        {
          files: {
            '.oxfmtrc.json': '{}\n',
            'app.ts': '',
          },
          inRepository: ['node_modules/.bin/biome', 'node_modules/.bin/oxfmt'],
        },
        'app.ts',
      );

      assert.deepStrictEqual(outcome.calls, [`oxfmt in ${outcome.root}: --write --no-error-on-unmatched-pattern ${outcome.root}/app.ts`]);
    });
  });

  it.effect('a preset takes the glob an entry gives in place of its own', () => {
    return Effect.gen(function* () {
      const config = formatConfig([
        {
          glob: 'web/**/*.ts',
          preset: 'prettier',
        },
      ]);

      const project = yield* formatProject(config, {
        files: {
          'tool.ts': '',
          'web/app.ts': '',
        },
        inRepository: ['node_modules/.bin/prettier'],
      });

      yield* formatOutcome(project, editedIn(project.root, 'tool.ts'));

      const outcome = yield* formatOutcome(project, editedIn(project.root, 'web/app.ts'));

      assert.deepStrictEqual(outcome.calls, [`prettier in ${project.root}: --write --ignore-unknown --log-level warn ${project.root}/web/app.ts`]);
    });
  });

  it.effect('a whenFile of several names has the formatter take a file where the folder holds any one of them, for a preset and a formatter written out', () => {
    return Effect.gen(function* () {
      const config = formatConfig([
        {
          preset: 'prettier',
          whenFile: ['.prettierrc', '.prettierrc.json'],
        },
        {
          glob: '**/*.ts',
          run: ['tidy', '{file}'],
          whenFile: ['tidy.json', 'config/tidy.json'],
        },
      ]);

      const programs = {
        inRepository: ['node_modules/.bin/prettier'],
        onPath: ['tidy'],
      };

      const prettier = yield* afterEdit(
        config,
        {
          ...programs,
          files: {
            '.prettierrc.json': '{}\n',
            'app.ts': '',
          },
        },
        'app.ts',
      );

      const tidy = yield* afterEdit(
        config,
        {
          ...programs,
          files: {
            'app.ts': '',
            'config/tidy.json': '{}\n',
          },
        },
        'app.ts',
      );

      const neither = yield* afterEdit(
        config,
        {
          ...programs,
          files: {
            'app.ts': '',
          },
        },
        'app.ts',
      );

      assert.deepStrictEqual(prettier.calls, [`prettier in ${prettier.root}: --write --ignore-unknown --log-level warn ${prettier.root}/app.ts`]);
      assert.deepStrictEqual(tidy.calls, [`tidy in ${tidy.root}: ${tidy.root}/app.ts`]);
      assert.deepStrictEqual([neither.calls, neither.stderr], [[], []]);
    });
  });
});
