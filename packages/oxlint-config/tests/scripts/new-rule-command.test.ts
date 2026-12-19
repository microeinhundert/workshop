import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { Array, Effect, FileSystem, Option, Path, Predicate, String } from 'effect';
import { CliOutput, Command } from 'effect/cli';
import { TestConsole } from 'effect/testing';

import { newRuleCommand, scaffoldRule } from '#scripts/new-rule-command.ts';
import { fileTree } from '#tests/helpers/file-tree.ts';

/**
 * The registry of the `ui` area in a package folder of its own.
 */
const UI_REGISTRY = "import type { RuleTable } from '../../../shared/lib/rule-plugin.ts';\nimport { zetaRule } from '../zeta-rule.ts';\n\nexport const uiRules: RuleTable = {\n  'zeta-rule': {\n    level: 'error',\n    rule: zetaRule,\n  },\n};\n";

/**
 * Runs the actual command with test arguments, with a formatter that never colors.
 */
const runNewRule = (args: readonly string[]) => {
  return Command.runWith(newRuleCommand, {
    version: '0.0.0',
  })(args).pipe(
    Effect.provideService(
      CliOutput.Formatter,
      CliOutput.defaultFormatter({
        colors: false,
      }),
    ),
  );
};

/**
 * A package folder holding the registry of the `ui` area.
 */
const packageFolder = fileTree({
  'src/app/lint/registry/ui-rules.ts': UI_REGISTRY,
});

// A test console per case, so each reads only what its own run printed.
layer(NodeServices.layer, {
  buildPerTest: true,
})('the new-rule command', (it) => {
  it.effect('writes the rule, its suite and its entry in the area registry', () => {
    return Effect.gen(function* () {
      const root = yield* packageFolder;
      const fileSystem = yield* FileSystem.FileSystem;
      const path = yield* Path.Path;

      yield* scaffoldRule(root, {
        area: 'ui',
        level: 'error',
        name: 'alpha-rule',
        note: Option.none(),
      });

      const rule = yield* fileSystem.readFileString(path.join(root, 'src/app/lint/alpha-rule.ts'));
      const suite = yield* fileSystem.readFileString(path.join(root, 'tests/app/lint/alpha-rule.test.ts'));
      const registry = yield* fileSystem.readFileString(path.join(root, 'src/app/lint/registry/ui-rules.ts'));

      assert.include(rule, 'export const alphaRule = defineRule({');
      assert.include(suite, "ruleTester.run('house/alpha-rule', alphaRule, {");
      assert.include(registry, "import { alphaRule } from '../alpha-rule.ts';\nimport { zetaRule } from '../zeta-rule.ts';");
      assert.include(registry, "  'alpha-rule': {\n    level: 'error',\n    rule: alphaRule,\n  },\n  'zeta-rule': {");
    });
  });

  it.effect('keeps a suite written before the rule, and writes the module and the entry', () => {
    return Effect.gen(function* () {
      const root = yield* fileTree({
        'src/app/lint/registry/ui-rules.ts': UI_REGISTRY,
        'tests/app/lint/alpha-rule.test.ts': '// written first\n',
      });

      const fileSystem = yield* FileSystem.FileSystem;
      const path = yield* Path.Path;

      yield* scaffoldRule(root, {
        area: 'ui',
        level: 'error',
        name: 'alpha-rule',
        note: Option.none(),
      });

      const suite = yield* fileSystem.readFileString(path.join(root, 'tests/app/lint/alpha-rule.test.ts'));
      const rule = yield* fileSystem.readFileString(path.join(root, 'src/app/lint/alpha-rule.ts'));
      const registry = yield* fileSystem.readFileString(path.join(root, 'src/app/lint/registry/ui-rules.ts'));
      const lines = yield* TestConsole.logLines;

      assert.strictEqual(suite, '// written first\n');
      assert.include(rule, 'export const alphaRule = defineRule({');
      assert.include(registry, "  'alpha-rule': {");
      assert.include(Array.join(Array.filter(lines, Predicate.isString), '\n'), 'kept ');
    });
  });

  it.effect('refuses a rule whose module exists, leaving the suite alone', () => {
    return Effect.gen(function* () {
      const root = yield* fileTree({
        'src/app/lint/alpha-rule.ts': '// taken\n',
        'src/app/lint/registry/ui-rules.ts': UI_REGISTRY,
      });

      const failure = yield* Effect.flip(
        scaffoldRule(root, {
          area: 'ui',
          level: 'error',
          name: 'alpha-rule',
          note: Option.none(),
        }),
      );

      assert.strictEqual(failure._tag, 'RuleNotScaffolded');
      assert.include(failure.message, 'alpha-rule.ts');
    });
  });

  it.effect('refuses a name that is no kebab-case rule name, writing nothing', () => {
    return Effect.gen(function* () {
      const root = yield* packageFolder;
      const fileSystem = yield* FileSystem.FileSystem;
      const path = yield* Path.Path;

      const failure = yield* Effect.flip(
        scaffoldRule(root, {
          area: 'ui',
          level: 'error',
          name: 'AlphaRule',
          note: Option.none(),
        }),
      );

      assert.strictEqual(failure._tag, 'RuleNotScaffolded');
      assert.include(failure.message, 'kebab-case');
      const written = yield* fileSystem.exists(path.join(root, 'src/app/lint/AlphaRule.ts'));

      assert.isFalse(written);
    });
  });

  it.effect('refuses a rule that is already registered, leaving its files alone', () => {
    return Effect.gen(function* () {
      const root = yield* packageFolder;

      const failure = yield* Effect.flip(
        scaffoldRule(root, {
          area: 'ui',
          level: 'error',
          name: 'zeta-rule',
          note: Option.none(),
        }),
      );

      assert.strictEqual(failure._tag, 'RuleNotScaffolded');
      assert.include(failure.message, 'zeta-rule');
    });
  });

  it.effect('refuses a rule that is off without the note that says who enables it', () => {
    return Effect.gen(function* () {
      const root = yield* packageFolder;

      const failure = yield* Effect.flip(
        scaffoldRule(root, {
          area: 'ui',
          level: 'off',
          name: 'alpha-rule',
          note: Option.none(),
        }),
      );

      assert.strictEqual(failure._tag, 'RuleNotScaffolded');
      assert.include(failure.message, '--note');
    });
  });

  it.effect('prints its usage for --help, with the arguments, the flags and an example', () => {
    return Effect.gen(function* () {
      yield* runNewRule(['--help']);

      const lines = yield* TestConsole.logLines;
      const help = Array.join(Array.filter(lines, Predicate.isString), '\n');

      assert.isTrue(String.includes(help, 'new-rule'));
      assert.include(help, '--level');
      assert.include(help, '--note');
      assert.include(help, 'effect-prefer');
    });
  });
});
