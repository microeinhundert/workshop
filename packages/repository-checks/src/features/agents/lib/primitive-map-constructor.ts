import { checkConstructor, type CheckContext, type Finding, NoOptionsSchema } from '@microeinhundert/workspace-checks';
import { Array, Effect, FileSystem, Option, Path, Record, Result, Schema } from 'effect';

import { exportsAdmit, mapCommands, mapPaths, mapSpecifiers, moduleFiles, type ModuleSpecifier, parseSpecifier, tasksWithoutModules } from '#src/features/agents/lib/primitive-map.ts';

/**
 * The Effect playbook's primitive map, relative to the repository root.
 */
const PRIMITIVE_MAP = '.agents/skills/effect/references/primitive-map.md';

/**
 * A command the auditor's read-only shell runs: one `grep`, `find` or `sed -n`, with no pipe, redirect, chaining,
 * command substitution or `find` action that writes or runs something.
 */
export const READ_ONLY_COMMAND = /^(?:grep|find|sed -n) (?!.*(?:[|;&`]|\$\(|\s[<>]))(?!.*\s-(?:delete|exec|execdir|ok|okdir|fprint\w*)\b).*$/u;

/**
 * The part of a package's `package.json` that the map's specifiers are checked against.
 */
const PackageExportsSchema = Schema.fromJsonString(
  Schema.Struct({
    exports: Schema.Record(Schema.String, Schema.Unknown),
  }),
);

/**
 * Decodes the text of a `package.json` to its `exports`, none where it has no `exports` map.
 */
const decodePackageExports = Schema.decodeOption(PackageExportsSchema);

/**
 * A finding about something the map names, the map and that thing as its subject.
 */
const mapFinding = (named: string, message: string, fix: string): Finding => {
  return {
    fix,
    message: `${PRIMITIVE_MAP} ${message}`,
    subject: `${PRIMITIVE_MAP}: ${named}`,
  };
};

/**
 * The finding of a map that names nothing of a kind, which the check would otherwise pass without reading anything.
 */
const emptyFinding = (named: readonly string[], kind: string): readonly Finding[] => {
  if (Array.isReadonlyArrayNonEmpty(named)) {
    return [];
  }

  return [mapFinding(`no ${kind}`, `names no ${kind}, so the check reads none.`, `Restore the map's ${kind}s, or correct the form the check reads them in.`)];
};

/**
 * The findings of the map's text alone: its tasks without a modules line in the form the check reads, and its commands
 * that are not a single read-only `grep`, `find` or `sed -n`.
 */
const textFindings = (text: string): readonly Finding[] => {
  const tasks = Array.map(tasksWithoutModules(text), (task) => {
    return mapFinding(task, `has the task ${task} without a "Modules to check" line in the form the check reads (\`- Modules to check: \\\`<specifier>\\\`\`).`, "Write the task's modules as `- Modules to check:` and its backticked specifiers.");
  });

  const commands = Array.filterMap(mapCommands(text), (command) => {
    if (READ_ONLY_COMMAND.test(command)) {
      return Result.failVoid;
    }

    return Result.succeed(
      mapFinding(command, `shows the command ${command}, which is not a single read-only grep, find or sed -n.`, "Show a single `grep`, `find` or `sed -n` without a pipe, a redirect, a chain or a `find` action, as the auditor's read-only shell runs it."),
    );
  });

  return [...tasks, ...commands];
};

/**
 * The finding of a `node_modules/` path of the map that does not exist below the root.
 */
const pathFinding = Effect.fnUntraced(function* (root: string, relative: string) {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;

  if (yield* fileSystem.exists(path.join(root, relative))) {
    return Option.none();
  }

  return Option.some(mapFinding(relative, `names the path ${relative}, which does not exist in the installed packages.`, 'Name a path the installed packages hold, or correct it.'));
});

/**
 * The keys of the `exports` map of an installed package's manifest, none where it has no such map.
 */
const exportedKeys = Effect.fnUntraced(function* (manifest: string) {
  const fileSystem = yield* FileSystem.FileSystem;
  const text = yield* fileSystem.readFileString(manifest);

  return Option.match(decodePackageExports(text), {
    onNone: Array.empty<string>,
    onSome: ({ exports }) => {
      return Record.keys(exports);
    },
  });
});

/**
 * The finding of a module whose installed package has no source file for it.
 */
const sourceFinding = Effect.fnUntraced(function* (root: string, specifier: string, module: ModuleSpecifier) {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  const candidates = moduleFiles(module);

  const sources = yield* Effect.filter(
    candidates,
    (file) => {
      return fileSystem.exists(path.join(root, file));
    },
    {
      concurrency: 1,
    },
  );

  if (Array.isReadonlyArrayNonEmpty(sources)) {
    return Option.none();
  }

  return Option.some(mapFinding(specifier, `names the module ${specifier}, which has no source file (${Array.join(candidates, ' or ')}).`, 'Name a module whose source the installed package holds, or correct the specifier.'));
});

/**
 * The finding of a module whose package is not installed or does not export it, or has no source file for it.
 */
const moduleFinding = Effect.fnUntraced(function* (root: string, specifier: string, module: ModuleSpecifier) {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  const manifest = path.join(root, 'node_modules', module.packageName, 'package.json');

  if (!(yield* fileSystem.exists(manifest))) {
    return Option.some(mapFinding(specifier, `names the module ${specifier}, whose package ${module.packageName} is not installed.`, 'Name a module of an installed package, or correct the specifier.'));
  }

  const keys = yield* exportedKeys(manifest);

  if (!exportsAdmit(keys, module.subpath)) {
    return Option.some(mapFinding(specifier, `names the module ${specifier}, which the package ${module.packageName} does not export.`, 'Name a module the installed package exports, or correct the specifier.'));
  }

  return yield* sourceFinding(root, specifier, module);
});

/**
 * The finding of a specifier of the map that is no module specifier, names a package that is not installed or does not
 * export it, or a module without a source file.
 */
const specifierFinding = (root: string, specifier: string) => {
  return Option.match(parseSpecifier(specifier), {
    onNone: () => {
      return Effect.succeedSome(mapFinding(specifier, `names ${specifier} as a module, which is no module specifier.`, 'Write the module as `<package>/<Path>`, or as a bare package name.'));
    },
    onSome: (module) => {
      return moduleFinding(root, specifier, module);
    },
  });
};

/**
 * Every path, module, task and command of the map's text that is wrong.
 */
const textFindingsIn = Effect.fnUntraced(function* (root: string, text: string) {
  const paths = mapPaths(text);
  const specifiers = mapSpecifiers(text);

  const missingPaths = yield* Effect.forEach(
    paths,
    (relative) => {
      return pathFinding(root, relative);
    },
    {
      concurrency: 'unbounded',
    },
  );

  const wrongSpecifiers = yield* Effect.forEach(
    specifiers,
    (specifier) => {
      return specifierFinding(root, specifier);
    },
    {
      concurrency: 'unbounded',
    },
  );

  return [...emptyFinding(paths, 'node_modules path'), ...emptyFinding(specifiers, 'module'), ...emptyFinding(mapCommands(text), 'command'), ...textFindings(text), ...Array.getSomes(missingPaths), ...Array.getSomes(wrongSpecifiers)];
});

/**
 * The finding of a checkout without `node_modules`, which the map's paths and modules point into.
 */
const UNINSTALLED: Finding = {
  fix: 'Run `npm ci` in the checkout.',
  message: `The checkout has no node_modules, which the paths and modules of ${PRIMITIVE_MAP} point into.`,
  subject: 'node_modules',
};

/**
 * The finding of a repository without the map.
 */
const MAP_MISSING: Finding = {
  fix: `Restore ${PRIMITIVE_MAP}, or remove the Check from the configuration.`,
  message: `The Effect playbook's primitive map ${PRIMITIVE_MAP} does not exist.`,
  subject: PRIMITIVE_MAP,
};

/**
 * What the check finds in the repository: a checkout without `node_modules` or without the map alone, since every
 * other finding reads them, else every task, command, path and module of the map that is wrong.
 */
const mapFindings = Effect.fnUntraced(function* (context: CheckContext) {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  const map = path.join(context.root, PRIMITIVE_MAP);

  if (!(yield* fileSystem.exists(path.join(context.root, 'node_modules')))) {
    return [UNINSTALLED];
  }

  if (!(yield* fileSystem.exists(map))) {
    return [MAP_MISSING];
  }

  const text = yield* fileSystem.readFileString(map);

  return yield* textFindingsIn(context.root, text);
});

/**
 * Builds the `primitive-map` Check: every module the Effect playbook's primitive map names exists in the installed
 * packages and is exported, every `node_modules/` path it names exists, every task lists its modules in the form the
 * check reads, and every command it shows is a single read-only `grep`, `find` or `sed -n`, so the map fails when an
 * Effect upgrade renames or removes a module.
 */
export const PRIMITIVE_MAP_CONSTRUCTOR = checkConstructor({
  make: (_options, entry) => {
    return {
      id: entry.id,
      run: mapFindings,
    };
  },
  name: 'primitive-map',
  options: NoOptionsSchema,
});
