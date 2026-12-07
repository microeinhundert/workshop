import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { Array, Effect, FileSystem, type HashSet, Path, pipe, Predicate, Record, Result, String } from 'effect';
import type { Rule } from 'vite-plus/lint/plugins';

import { HOUSE_RULES } from '#src/app/house-rules.ts';
import { bannedMemberRules } from '#src/app/lint/registry/banned-member-rules.ts';
import { effectRules } from '#src/app/lint/registry/effect-rules.ts';
import { projectRules } from '#src/app/lint/registry/project-rules.ts';
import { styleRules } from '#src/app/lint/registry/style-rules.ts';
import { testsRules } from '#src/app/lint/registry/tests-rules.ts';
import { typesRules } from '#src/app/lint/registry/types-rules.ts';
import { uiRules } from '#src/app/lint/registry/ui-rules.ts';
import housePlugin from '#src/app/plugin.ts';

/**
 * Everything a module of `src/app/lint/` exports: its rule, and for some a table of names its rule reads.
 */
type Exported = HashSet.HashSet<string> | readonly string[] | Rule;

/**
 * The exports of a module of `src/app/lint/` by name.
 */
type RuleModule = { readonly [Key in string]: Exported };

/**
 * The area modules of the registry, each with the rules it registers.
 */
const AREAS: readonly (readonly [string, readonly Rule[]])[] = [
  ['bannedMemberRules', Record.values(bannedMemberRules)],
  ['effectRules', Record.values(effectRules)],
  ['projectRules', Record.values(projectRules)],
  ['styleRules', Record.values(styleRules)],
  ['testsRules', Record.values(testsRules)],
  ['typesRules', Record.values(typesRules)],
  ['uiRules', Record.values(uiRules)],
];

/**
 * Whether an export is a rule: an object with a `create` or a `createOnce`, which no table of names a rule module also
 * exports has.
 */
const isRule = (value: Exported): value is Rule => {
  return Predicate.hasProperty(value, 'create') || Predicate.hasProperty(value, 'createOnce');
};

/**
 * The names of the area modules that register a rule, one per registration.
 */
const registrationsOf = (rule: Rule) => {
  return Array.flatMap(AREAS, ([area, rules]) => {
    return Array.filterMap(rules, (registered) => {
      if (registered !== rule) {
        return Result.failVoid;
      }

      return Result.succeed(area);
    });
  });
};

/**
 * What is wrong with a module of `src/app/lint/`: it exports no rule, or none or several area modules list a rule it
 * exports.
 */
const problemsOf = Effect.fn('problemsOf')(function* (file: string) {
  const specifier = `#src/app/lint/${file}`;

  const exported: RuleModule = yield* Effect.promise((): Promise<RuleModule> => {
    return import(specifier);
  });

  const rules = Array.filterMap(Record.toEntries(exported), ([name, value]) => {
    if (!isRule(value)) {
      return Result.failVoid;
    }

    return Result.succeed({
      name,
      rule: value,
    });
  });

  // A module that exports no rule is a helper in the rules' directory, or a rule this test no longer recognises: a test that checks nothing must not pass.
  if (Array.isReadonlyArrayEmpty(rules)) {
    return [`${file} exports no rule`];
  }

  return Array.filterMap(rules, ({ name, rule }) => {
    const areas = registrationsOf(rule);

    if (areas.length === 1) {
      return Result.failVoid;
    }

    return Result.succeed(`${file} (${name}) is registered in ${areas.length} area modules (${Array.join(areas, ', ')})`);
  });
});

/**
 * The registered rules that `HOUSE_RULES` leaves out because a package's own lint configuration enables them where they
 * apply (rules of a kind of application, such as a Worker). A rule joins this list with the package that enables it; any
 * other rule is named in `HOUSE_RULES`, as an error or turned off with the reason.
 */
const ENABLED_BY_A_PACKAGE: readonly string[] = ['house/no-effect-from-result', 'house/no-silent-command-failure', 'house/no-unbounded-byte-buffer', 'house/no-worker-environment-import', 'house/single-service-module'];

layer(NodeServices.layer)('the registry of the house plugin', (it) => {
  it.effect('registers every rule module of src/app/lint/ in exactly one area module', () => {
    return Effect.gen(function* () {
      const fileSystem = yield* FileSystem.FileSystem;
      const path = yield* Path.Path;
      const names = yield* fileSystem.readDirectory(path.join(import.meta.dirname, '..', '..', 'src', 'app', 'lint'));
      const files = pipe(names, Array.filter(String.endsWith('.ts')), Array.sort(String.Order));

      const problems = yield* Effect.forEach(files, problemsOf, {
        concurrency: 1,
      });

      assert.deepStrictEqual(Array.flatten(problems), [], 'Register each rule in exactly one module of src/app/lint/registry/');
    });
  });

  it.effect('enables every registered rule in HOUSE_RULES', () => {
    return Effect.sync(() => {
      const enabled = Record.keys({
        ...HOUSE_RULES,
      });

      const missing = Array.filterMap(Record.keys(housePlugin.rules), (name) => {
        const code = `house/${name}`;

        if (Array.contains(enabled, code) || Array.contains(ENABLED_BY_A_PACKAGE, code)) {
          return Result.failVoid;
        }

        return Result.succeed(code);
      });

      assert.deepStrictEqual(missing, [], 'Name each registered rule in HOUSE_RULES of src/app/house-rules.ts, as an error or with the reason it is off');
    });
  });
});
