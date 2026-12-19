import { Array, Console, Effect, FileSystem, Option, Path, String } from 'effect';
import { Argument, Command, Flag } from 'effect/cli';

import { isRuleName, type NewRule, registerRule, RuleArea, RuleLevel, ruleModule, ruleSuite } from '../src/shared/lib/rule-scaffold.ts';
import { RuleNotScaffolded } from './lint-request-failures.ts';

/**
 * What the command line asks for: the rule, the area of the registry that holds it, the level of its entry and, for a
 * rule that is off, the note that says who enables it.
 */
interface ScaffoldRequest extends NewRule {
  readonly area: typeof RuleArea.Type;
}

/**
 * The files a rule is written to, below the package's folder.
 */
interface RuleFiles {
  readonly module: string;
  readonly registry: string;
  readonly suite: string;
}

/**
 * Fails for a name that is no kebab-case rule name, and for a rule that is off without a note.
 */
const checkRequest = Effect.fn('checkRequest')(function* ({ level, name, note }: ScaffoldRequest) {
  if (!isRuleName(name)) {
    return yield* RuleNotScaffolded.make({
      message: `Name the rule in kebab-case (\`no-bare-ignore\`), not ${name}.`,
    });
  }

  if (level === 'off' && Option.isNone(note)) {
    return yield* RuleNotScaffolded.make({
      message: 'A rule that is off needs `--note`, saying who enables it.',
    });
  }
});

/**
 * The files of a rule: its module, its suite and the registry of its area.
 */
const ruleFiles = Effect.fn('ruleFiles')(function* (root: string, { area, name }: ScaffoldRequest) {
  const path = yield* Path.Path;

  const files: RuleFiles = {
    module: path.join(root, 'src/app/lint', String.concat(name, '.ts')),
    registry: path.join(root, 'src/app/lint/registry', String.concat(area, '-rules.ts')),
    suite: path.join(root, 'tests/app/lint', String.concat(name, '.test.ts')),
  };

  return files;
});

/**
 * Fails for a rule whose module exists or that its registry names; gives the registry's text otherwise. A suite that
 * exists is no obstacle: it was written first, and the scaffold keeps it.
 */
const unregisteredIn = Effect.fn('unregisteredIn')(function* (files: RuleFiles, name: string) {
  const fileSystem = yield* FileSystem.FileSystem;

  const taken = yield* Effect.filter([files.module], (file) => {
    return fileSystem.exists(file);
  });

  const registry = yield* fileSystem.readFileString(files.registry);

  if (Array.isReadonlyArrayNonEmpty(taken) || String.includes(registry, `'${name}':`)) {
    return yield* RuleNotScaffolded.make({
      message: `The rule ${name} exists: ${Array.join(taken, ', ')} ${files.registry}.`,
    });
  }

  return registry;
});

/**
 * Writes the suite of a rule and says so, or keeps the suite that exists.
 */
const writeSuite = Effect.fn('writeSuite')(function* (files: RuleFiles, name: string) {
  const fileSystem = yield* FileSystem.FileSystem;
  const suiteExists = yield* fileSystem.exists(files.suite);

  if (suiteExists) {
    yield* Console.log(`wrote ${files.module} and the entry in ${files.registry}; kept ${files.suite}`);

    return;
  }

  yield* fileSystem.writeFileString(files.suite, ruleSuite(name));

  yield* Console.log(`wrote ${files.module}, ${files.suite} and the entry in ${files.registry}`);
});

/**
 * Writes a new house rule from the template: its module `src/app/lint/<name>.ts`, its suite
 * `tests/app/lint/<name>.test.ts` with a rejected case the rule does not report yet, and its import and entry, at the
 * level asked for, in the area's module of `src/app/lint/registry/`. It writes nothing for a name that is no kebab-case
 * rule name, for a rule whose module exists or that its registry names, or for a rule that is off without a note. A
 * suite that exists is kept: a rule written test-first has its suite before its module.
 */
export const scaffoldRule = Effect.fn('scaffoldRule')(function* (root: string, request: ScaffoldRequest) {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;

  yield* checkRequest(request);

  const files = yield* ruleFiles(root, request);
  const registry = yield* unregisteredIn(files, request.name);

  yield* fileSystem.makeDirectory(path.dirname(files.suite), {
    recursive: true,
  });
  yield* fileSystem.writeFileString(files.module, ruleModule(request.name));
  yield* fileSystem.writeFileString(files.registry, registerRule(registry, request));

  yield* writeSuite(files, request.name);
});

/**
 * The `new-rule` command line: the rule's name and area as arguments, its level and note as flags, whose `--help` is
 * the usage.
 */
export const newRuleCommand = Command.make(
  'new-rule',
  {
    area: Argument.Literals('area', RuleArea.literals).pipe(Argument.withDescription('The area of the registry that holds the rule: the module `src/app/lint/registry/<area>-rules.ts`')),
    level: Flag.Literals('level', RuleLevel.literals).pipe(Flag.withDescription('The level the rule is enabled at'), Flag.withDefault('error')),
    name: Argument.String('name').pipe(Argument.withDescription('The rule name in kebab-case, as `house/<name>` names it')),
    note: Flag.String('note').pipe(Flag.optional, Flag.withDescription('Who enables a rule that is off (the `note` of its entry); required with `--level off`')),
  },
  ({ area, level, name, note }) => {
    return Effect.gen(function* () {
      const path = yield* Path.Path;

      yield* scaffoldRule(path.dirname(import.meta.dirname), {
        area,
        level,
        name,
        note,
      });
    });
  },
).pipe(
  Command.withDescription(
    'Scaffolds a house rule: its module, its suite (which fails until the rule reports its rejected case) and its entry in the registry of its area. Fill in the rule, fix what it reports across the workspace and document it (packages/oxlint-config/AGENTS.md#adding-a-rule).',
  ),
  Command.withExamples([
    {
      command: 'npm run new-rule -- effect no-bare-ignore',
      description: 'Scaffold house/no-bare-ignore in the effect area, enabled as an error',
    },
    {
      command: 'npm run new-rule -- effect-prefer prefer-x --level off --note "Enabled by the site package."',
      description: 'Scaffold a rule that a package enables where it applies',
    },
  ]),
);
