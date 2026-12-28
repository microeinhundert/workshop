import { assert, layer } from '@effect/vitest';
import { Array, Effect, Record, Schema } from 'effect';

import { FormatterPresetNameSchema } from '#src/features/format/model/formatter-presets.ts';
import { FindingReaderNameSchema } from '#src/features/lint/model/finding-readers.ts';
import { LinterPresetNameSchema } from '#src/features/lint/model/linter-presets.ts';
import { PERMISSION_PRESETS } from '#src/features/permissions/model/permission-presets.ts';
import { REFERENCE_LAYER } from '#tooling/reference/reference-layer.ts';
import { referenceModel } from '#tooling/reference/reference-model.ts';

/**
 * Writes a value as JSON text.
 */
const encodeJson = Schema.encodeEffect(Schema.fromJsonString(Schema.Unknown));

layer(REFERENCE_LAYER)('The reference of the presets', (it) => {
  it.effect('lists every formatter preset and every list of permission rules', () => {
    return Effect.gen(function* () {
      const reference = yield* referenceModel;

      assert.sameMembers(
        Array.map(reference.presets.formatter, (preset) => {
          return preset.name;
        }),
        [...FormatterPresetNameSchema.literals],
      );
      assert.deepInclude(reference.presets.formatter, {
        globs: ['**/*.go'],
        missingHint: 'install Go, which brings gofmt',
        name: 'gofmt',
        run: ['gofmt', '-w', '{file}'],
        whenFiles: [],
        wrapIf: null,
      });
      assert.deepStrictEqual(
        Array.map(reference.presets.permissions, ({ name }) => {
          return name;
        }),
        Record.keys(PERMISSION_PRESETS),
      );
      assert.deepInclude(reference.presets.permissions, {
        name: 'PUBLISHING',
        rules: PERMISSION_PRESETS.PUBLISHING,
      });
    });
  });

  it.effect('lists every linter preset with its command, what it runs behind, its files and its finding shape', () => {
    return Effect.gen(function* () {
      const reference = yield* referenceModel;

      assert.sameMembers(
        Array.map(reference.presets.linter, (preset) => {
          return preset.name;
        }),
        [...LinterPresetNameSchema.literals],
      );
      assert.deepInclude(reference.presets.linter, {
        findings: 'clang-tidy',
        findingsExitCodes: [1],
        globs: ['**/*.{c,cc,cpp,cxx,c++,m,mm}'],
        missingHint: 'install clang-tidy, such as with `apt install clang-tidy`, or with `brew install llvm` and its `bin` folder put on PATH',
        name: 'clang-tidy',
        needs: 'a compile database (`compile_commands.json`) in the folder of a source or one above it',
        rerunOn: ['**/*.{h,hh,hpp,hxx,h++,inl,ipp,tpp}', '**/*.{ccm,cppm,ixx}', '**/.clang-tidy', '**/compile_commands.json', '**/compile_flags.txt'],
        run: ['clang-tidy', '--quiet', '--use-color=false', '--warnings-as-errors=*', '{files}'],
        whenFiles: ['.clang-tidy'],
        wrapIf: null,
      });
      assert.deepInclude(reference.presets.linter, {
        findings: null,
        findingsExitCodes: [1],
        globs: ['**/*.rb', '**/*.rake', '**/*.gemspec', '**/Gemfile', '**/Rakefile', '**/config.ru'],
        missingHint: 'add rubocop to the Gemfile and run `bundle install`, or `gem install rubocop`',
        name: 'rubocop',
        needs: null,
        rerunOn: ['**/*.{yaml,yml}', '**/.rubocop', '**/Gemfile.lock'],
        run: ['rubocop', '--force-exclusion', '{files}'],
        whenFiles: ['.rubocop.yml', '.config/.rubocop.yml', '.config/rubocop/config.yml'],
        wrapIf: {
          file: 'Gemfile.lock',
          prefix: ['bundle', 'exec'],
        },
      });
    });
  });

  it.effect('says of the eslint preset that it needs a flat configuration, since ESLint refuses its command without one', () => {
    return Effect.gen(function* () {
      const reference = yield* referenceModel;

      assert.deepInclude(reference.presets.linter, {
        findings: null,
        findingsExitCodes: [1],
        globs: ['**/*'],
        missingHint: 'run {install}; a fresh worktree has no node_modules',
        name: 'eslint',
        needs: 'ESLint 8.51 or later with a flat configuration (`eslint.config.js`); with an `.eslintrc` file ESLint refuses the command',
        rerunOn: ['**/*'],
        run: ['node_modules/.bin/eslint', '--no-warn-ignored', '{files}'],
        whenFiles: [],
        wrapIf: null,
      });
    });
  });

  it.effect('says of every linter preset which exit codes are findings, the one a tool uses for more than findings too', () => {
    return Effect.gen(function* () {
      const reference = yield* referenceModel;

      const codes = Array.map(reference.presets.linter, ({ findingsExitCodes, name }) => {
        return [name, findingsExitCodes];
      });

      assert.deepStrictEqual(codes, [
        ['biome', [1]],
        ['clang-tidy', [1]],
        ['eslint', [1]],
        ['go-vet', [1, 2]],
        ['oxlint', [1]],
        ['rubocop', [1]],
        ['ruff', [1]],
        ['standardrb', [1]],
        ['tsc', [1, 2]],
      ]);
    });
  });

  it.effect('names every preset in the description of the option that takes its name', () => {
    return Effect.gen(function* () {
      const reference = yield* referenceModel;
      const policies = yield* encodeJson(reference.policies);

      assert.include(policies, 'The formatter the kit knows by this name: `biome`, `clang-format`, `gofmt`, `oxfmt`, `prettier`, `rubocop`, `ruff`, `standardrb`.');
      assert.include(policies, 'The linter the kit knows by this name: `biome`, `clang-tidy`, `eslint`, `go-vet`, `oxlint`, `rubocop`, `ruff`, `standardrb`, `tsc`.');
    });
  });

  it.effect('lists every finding shape with what it shows once', () => {
    return Effect.gen(function* () {
      const reference = yield* referenceModel;

      assert.sameMembers(
        Array.map(reference.findingReaders, ({ name }) => {
          return name;
        }),
        [...FindingReaderNameSchema.literals],
      );
      assert.deepInclude(reference.findingReaders, {
        name: 'tsc',
        shows: 'shows a message once that several places have, with how many more there are',
      });
    });
  });
});
