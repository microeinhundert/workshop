import { Array, Console, Effect, FileSystem, Option, Path, String } from 'effect';
import { Argument, Command, Flag } from 'effect/cli';

import { isRuleName } from '../../features/rule-scaffold/lib/rule-name.ts';
import { hasRoomForRule, type NewRule, registerRule, registryParts, RuleArea, RuleLevel } from '../../features/rule-scaffold/lib/rule-registry.ts';
import { ruleModule, ruleSuite } from '../../features/rule-scaffold/lib/rule-templates.ts';
import { RuleNotScaffolded } from './new-rule-failures.ts';

/**
 * What the command line asks for: the rule, the area of the registry that holds it, the
 * level of its entry and, for a rule that is off, the note that says who enables it.
 */
interface ScaffoldRequest extends NewRule {
  readonly area: typeof RuleArea.Type;
}

/**
 * The files a rule is written to, below the package's folder.
 */
interface RuleFiles {
  readonly module: string;
  readonly registries: readonly string[];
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
 * The files of a rule: its module and its suite, and the registry modules of its area.
 */
const ruleFiles = Effect.fn('ruleFiles')(function* (root: string, { area, name }: ScaffoldRequest) {
  const path = yield* Path.Path;

  return {
    module: path.join(root, 'src/app/lint', String.concat(name, '.ts')),
    registries: Array.map(registryParts(area), (part) => {
      return path.join(root, 'src/app/lint/registry', String.concat(part, '-rules.ts'));
    }),
    suite: path.join(root, 'tests/app/lint', String.concat(name, '.test.ts')),
  };
});

/**
 * A registry module of an area: its path and its text.
 */
interface Registry {
  readonly file: string;
  readonly source: string;
}

/**
 * The paths of registry modules.
 */
const paths = (registries: readonly Registry[]): readonly string[] => {
  return Array.map(registries, ({ file }) => {
    return file;
  });
};

/**
 * The paths of registry modules, as a list in a message.
 */
const filesOf = (registries: readonly Registry[]): string => {
  return Array.join(paths(registries), ', ');
};

/**
 * The text of each registry module of the area, with its path.
 */
const readRegistries = Effect.fn('readRegistries')(function* (files: RuleFiles) {
  const fileSystem = yield* FileSystem.FileSystem;

  return yield* Effect.forEach(
    files.registries,
    (file) => {
      return Effect.map(fileSystem.readFileString(file), (source) => {
        return {
          file,
          source,
        };
      });
    },
    {
      concurrency: 1,
    },
  );
});

/**
 * The first registry of the area with room for the rule within the line
 * limit of the lint, or a failure that names the area's registries.
 */
const registryWithRoom = (registries: readonly Registry[], request: ScaffoldRequest) => {
  return Option.match(
    Array.findFirst(registries, ({ source }) => {
      return hasRoomForRule(source, request);
    }),
    {
      onNone: () => {
        return RuleNotScaffolded.make({
          message: `No registry of the ${request.area} area has room for another rule within the line limit: ${filesOf(registries)}. Split the area by concern into parts (AREA_PARTS in src/features/rule-scaffold/lib/rule-registry.ts).`,
        });
      },
      onSome: (registry) => {
        return Effect.succeed(registry);
      },
    },
  );
};

/**
 * Fails for a rule whose module exists or that a registry of its area names, and for an area none of whose registries
 * has room for another entry within the line limit of the lint; gives the first registry with room and its text
 * otherwise. A suite that exists is no obstacle: it was written first, and the scaffold keeps it.
 */
const registryFor = Effect.fn('registryFor')(function* (files: RuleFiles, request: ScaffoldRequest) {
  const fileSystem = yield* FileSystem.FileSystem;
  const moduleExists = yield* fileSystem.exists(files.module);
  const registries = yield* readRegistries(files);

  const named = Array.filter(registries, ({ source }) => {
    return String.includes(source, `'${request.name}':`);
  });

  if (moduleExists || Array.isReadonlyArrayNonEmpty(named)) {
    return yield* RuleNotScaffolded.make({
      message: `The rule ${request.name} exists: ${Array.join(Array.appendAll(moduleExists ? [files.module] : [], paths(named)), ', ')}.`,
    });
  }

  return yield* registryWithRoom(registries, request);
});

/**
 * Writes the suite of a rule and says so, or keeps the suite that exists.
 */
const writeSuite = Effect.fn('writeSuite')(function* (files: RuleFiles, registry: string, name: string) {
  const fileSystem = yield* FileSystem.FileSystem;
  const suiteExists = yield* fileSystem.exists(files.suite);

  if (suiteExists) {
    yield* Console.log(`wrote ${files.module} and the entry in ${registry}; kept ${files.suite}`);

    return;
  }

  yield* fileSystem.writeFileString(files.suite, ruleSuite(name));

  yield* Console.log(`wrote ${files.module}, ${files.suite} and the entry in ${registry}`);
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
  const registry = yield* registryFor(files, request);

  yield* fileSystem.makeDirectory(path.dirname(files.suite), {
    recursive: true,
  });
  yield* fileSystem.writeFileString(files.module, ruleModule(request.name));
  yield* fileSystem.writeFileString(registry.file, registerRule(registry.source, request));

  yield* writeSuite(files, registry.file, request.name);
});

/**
 * The `new-rule` command line: the rule's name and area as arguments,
 * its level and note as flags, whose `--help` is the usage.
 */
export const newRuleCommand = Command.make(
  'new-rule',
  {
    area: Argument.Literals('area', RuleArea.literals).pipe(Argument.withDescription('The area of the registry that holds the rule: the module `src/app/lint/registry/<area>-rules.ts`')),
    level: Flag.Literals('level', RuleLevel.literals).pipe(Flag.withDescription('The level the rule is enabled at'), Flag.withDefault('error')),
    name: Argument.String('name').pipe(Argument.withDescription('The rule name in kebab-case, as `house/<name>` names it')),
    note: Flag.String('note').pipe(Flag.optional, Flag.withDescription('Who enables a rule that is off (the `note` of its entry); required with `--level off`')),
  },
  Effect.fn('newRuleCommand')(function* ({ area, level, name, note }) {
    const path = yield* Path.Path;

    yield* scaffoldRule(path.join(import.meta.dirname, '..', '..', '..'), {
      area,
      level,
      name,
      note,
    });
  }),
).pipe(
  Command.withDescription(
    'Scaffolds a house rule: its module, its suite (which fails until the rule reports its rejected case) and its entry in the registry of its area. Fill in the rule, fix what it reports across the workspace and document it (packages/oxlint-config/docs/adding-a-rule.md).',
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
