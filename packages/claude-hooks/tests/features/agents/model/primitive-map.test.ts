import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { unindent } from '@studio/effect-kit';
import { Array, Effect, FileSystem, Option, Path, Record, Schema } from 'effect';

import { exportsAdmit, mapCommands, mapPaths, mapSpecifiers, moduleFiles, parseSpecifier, tasksWithoutModules } from '#src/features/agents/model/primitive-map.ts';

/**
 * The repository root, six folders above this file's folder.
 */
const REPOSITORY_ROOT = ['..', '..', '..', '..', '..', '..'];

/**
 * The map's path relative to the repository root.
 */
const PRIMITIVE_MAP = ['.agents', 'skills', 'effect', 'references', 'primitive-map.md'];

/**
 * A command the auditor's read-only shell runs: one `grep`, `find` or `sed -n`, with no pipe, redirect, chaining, command substitution or
 * `find` action that writes or runs something.
 */
const READ_ONLY_COMMAND = /^(?:grep|find|sed -n) (?!.*(?:[|;&`]|\$\(|\s[<>]))(?!.*\s-(?:delete|exec|execdir|ok|okdir|fprint\w*)\b).*$/u;

/**
 * Fenced blocks with and without language tags.
 */
const COMMANDS = Array.join(['```sh', 'grep -n x a.ts', '```', '', '```bash', '  find src -maxdepth 1', '```', '', '```', 'sed -n 1,2p b.ts', '```', ''], '\n');

/**
 * A map with one task and module names before and after it.
 */
const SAMPLE = unindent`
  Intro with \`node_modules/effect/src/\` and \`node_modules/effect/src/<Module>.ts\`.

  - **Absence**
    - Modules to check: \`effect/Option\`, \`@effect/ui\`
    - Where: \`node_modules/effect/AGENTS.md\`

  After the map, \`effect/Ignored\` is not a module to check.
`;

/**
 * The part of a package's `package.json` that the map's specifiers are checked against.
 */
const PackageExportsSchema = Schema.fromJsonString(
  Schema.Struct({
    exports: Schema.Record(Schema.String, Schema.Unknown),
  }),
);

/**
 * Decodes the text of a `package.json` to its `exports`.
 */
const decodePackageExports = Schema.decodeEffect(PackageExportsSchema);

/**
 * Fails the test, naming `npm ci`, unless the checkout at the root has its own `node_modules`, which the map's paths point into.
 */
const assertInstalled = Effect.fn('assertInstalled')(function* (root: string) {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  const installed = yield* fileSystem.exists(path.join(root, 'node_modules'));

  assert.isTrue(installed, `The checkout ${root} has no node_modules, which the map's paths point into: run \`npm ci\` in it.`);
});

/**
 * Fails the test unless the path exists below the repository root.
 */
const assertExists = Effect.fn('assertExists')(function* (root: string, relative: string) {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  const exists = yield* fileSystem.exists(path.join(root, relative));

  assert.isTrue(exists, `${relative} does not exist`);
});

/**
 * Fails the test unless the specifier names an installed module whose package exports it.
 */
const assertResolves = Effect.fn('assertResolves')(function* (root: string, specifier: string) {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  const parsed = parseSpecifier(specifier);

  assert.isTrue(Option.isSome(parsed), `${specifier} is not a module specifier`);

  const module = Option.getOrThrow(parsed);
  const { packageName, subpath } = module;
  const manifest = yield* fileSystem.readFileString(path.join(root, 'node_modules', packageName, 'package.json'));
  const { exports } = yield* decodePackageExports(manifest);

  assert.isTrue(exportsAdmit(Record.keys(exports), subpath), `${packageName} does not export ${subpath}`);

  const found = yield* Effect.filter(moduleFiles(module), (file) => {
    return fileSystem.exists(path.join(root, file));
  });

  assert.isTrue(Array.isReadonlyArrayNonEmpty(found), `${specifier} has no source file`);
});

layer(NodeServices.layer)('Primitive map', (it) => {
  it('reads the checkable paths of the map and leaves out placeholders', () => {
    assert.deepStrictEqual(mapPaths(SAMPLE), ['node_modules/effect/src/', 'node_modules/effect/AGENTS.md']);
  });

  it('reads the specifiers of the modules lines only', () => {
    assert.deepStrictEqual(mapSpecifiers(SAMPLE), ['effect/Option', '@effect/ui']);
  });

  it('names the tasks whose modules line drifted from the form it reads', () => {
    assert.deepStrictEqual(tasksWithoutModules(SAMPLE), []);
    assert.deepStrictEqual(tasksWithoutModules(`${SAMPLE}\n- **Drifted**\n  - **Modules to check:** \`effect/Array\`\n`), ['- **Drifted**']);
  });

  it('reads the command lines of every fenced block, whatever its language tag', () => {
    assert.deepStrictEqual(mapCommands(COMMANDS), ['grep -n x a.ts', 'find src -maxdepth 1', 'sed -n 1,2p b.ts']);
  });

  it('accepts only a single read-only grep, find or sed -n', () => {
    assert.match('grep -rn x node_modules/effect/src', READ_ONLY_COMMAND);
    assert.match("find node_modules/effect/src -maxdepth 1 -name '*.ts'", READ_ONLY_COMMAND);
    assert.match('grep -rn -i "<keyword>" node_modules/effect/AGENTS.md', READ_ONLY_COMMAND);
    assert.notMatch('grep x $(cat list)', READ_ONLY_COMMAND);
    assert.notMatch('grep -l x src | xargs rm', READ_ONLY_COMMAND);
    assert.notMatch('find src -delete', READ_ONLY_COMMAND);
    assert.notMatch('find src -exec rm {} +', READ_ONLY_COMMAND);
    assert.notMatch('ls src', READ_ONLY_COMMAND);
    assert.notMatch('grep x a.ts > out', READ_ONLY_COMMAND);
  });

  it('splits scoped and unscoped specifiers into package and subpath', () => {
    assert.deepStrictEqual(Option.getOrUndefined(parseSpecifier('@effect/ui/html/Html')), {
      packageName: '@effect/ui',
      subpath: 'html/Html',
    });
    assert.deepStrictEqual(Option.getOrUndefined(parseSpecifier('effect')), {
      packageName: 'effect',
      subpath: '',
    });
    assert.isTrue(Option.isNone(parseSpecifier('Not A Module')));
  });

  it('admits a subpath through its key or the wildcard, never an internal folder', () => {
    assert.isTrue(exportsAdmit(['.', './*'], 'Option'));
    assert.isTrue(exportsAdmit(['.', './testing'], 'testing'));
    assert.isTrue(exportsAdmit(['.'], ''));
    assert.isFalse(exportsAdmit(['.', './testing'], 'Option'));
    assert.isFalse(exportsAdmit(['.', './*'], 'internal/effect'));
  });

  it.effect('names only paths and modules that exist in the installed packages', () => {
    return Effect.gen(function* () {
      const fileSystem = yield* FileSystem.FileSystem;
      const path = yield* Path.Path;
      const root = path.join(import.meta.dirname, ...REPOSITORY_ROOT);
      yield* assertInstalled(root);

      const text = yield* fileSystem.readFileString(path.join(root, ...PRIMITIVE_MAP));
      const paths = mapPaths(text);
      const specifiers = mapSpecifiers(text);

      assert.isTrue(Array.isReadonlyArrayNonEmpty(paths), 'the map names no node_modules path');
      assert.isTrue(Array.isReadonlyArrayNonEmpty(specifiers), 'the map names no module');
      assert.deepStrictEqual(tasksWithoutModules(text), [], 'these tasks have no "Modules to check" line in the form the parser reads');

      assert.isTrue(Array.isReadonlyArrayNonEmpty(mapCommands(text)), 'the map has no command');

      Array.forEach(mapCommands(text), (command) => {
        assert.match(command, READ_ONLY_COMMAND, `${command} is not a read-only grep, find or sed -n`);
      });

      yield* Effect.forEach(
        paths,
        (relative) => {
          return assertExists(root, relative);
        },
        {
          concurrency: 'unbounded',
        },
      );

      yield* Effect.forEach(
        specifiers,
        (specifier) => {
          return assertResolves(root, specifier);
        },
        {
          concurrency: 'unbounded',
        },
      );
    });
  });
});
