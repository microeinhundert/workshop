import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { assertSome } from '@effect/vitest/utils';
import { unindent } from '@microeinhundert/effect-kit';
import { type FileTree, runCheck, temporaryRepository } from '@microeinhundert/workspace-checks/testing';
import { Array, Effect, Option, Struct } from 'effect';

import { PRIMITIVE_MAP_CONSTRUCTOR } from '#src/features/agents/lib/primitive-map-constructor.ts';
import { builtCheck } from '#tests/helpers/built-check.ts';

/**
 * Where the map lives, relative to the repository root.
 */
const MAP = '.agents/skills/effect/references/primitive-map.md';

/**
 * A map whose first task names an installed, exported module, and whose others name modules and paths that are wrong
 * in each way the check reads, with one command that is not read-only.
 */
const MAP_TEXT = unindent`
  Look in \`node_modules/demo/src/\` and \`node_modules/demo/GUIDE.md\`.

  - **Absence**
    - Modules to check: \`demo/Option\`, \`demo/Hidden\`, \`demo/Gone\`, \`absent/Thing\`, \`Not A Module\`
  - **Drifted**
    - **Modules to check:** \`demo/Option\`

  \`\`\`sh
  grep -rn x node_modules/demo/src
  grep -l x src | xargs rm
  \`\`\`
`;

/**
 * The manifest of the installed package `demo`, which exports `./Option` and `./Gone`.
 */
const DEMO_MANIFEST = {
  exports: {
    '.': './src/index.ts',
    './Gone': './src/Gone.ts',
    './Option': './src/Option.ts',
  },
  name: 'demo',
};

/**
 * The root manifest of every repository of the suite.
 */
const ROOT_MANIFEST = {
  name: 'root',
  workspaces: [],
};

/**
 * A repository with the map and an installed package `demo` that exports `./Option` and `./Gone` and holds only the
 * source of `Option`.
 */
const REPOSITORY: FileTree = {
  [MAP]: MAP_TEXT,
  'node_modules/demo/package.json': DEMO_MANIFEST,
  'node_modules/demo/src/Option.ts': 'export {};\n',
  'package.json': ROOT_MANIFEST,
};

/**
 * The subjects of the new Violations the Check finds in the repository of the given files.
 */
const subjectsIn = Effect.fn('subjectsIn')(function* (files: FileTree) {
  const root = yield* temporaryRepository(files);
  const check = yield* builtCheck(PRIMITIVE_MAP_CONSTRUCTOR);
  const run = yield* runCheck(check, root);

  return Array.map(run.newViolations, (violation) => {
    return violation.subject;
  });
});

layer(NodeServices.layer)('Primitive map Check', (it) => {
  it.effect('reports each path, module, task and command of the map that is wrong, and passes the rest', () => {
    return Effect.gen(function* () {
      const subjects = yield* subjectsIn(REPOSITORY);

      assert.deepStrictEqual(subjects, [`${MAP}: - **Drifted**`, `${MAP}: grep -l x src | xargs rm`, `${MAP}: node_modules/demo/GUIDE.md`, `${MAP}: demo/Hidden`, `${MAP}: demo/Gone`, `${MAP}: absent/Thing`, `${MAP}: Not A Module`]);
    });
  });

  it.effect('says how each is wrong and how to fix it', () => {
    return Effect.gen(function* () {
      const root = yield* temporaryRepository(REPOSITORY);
      const check = yield* builtCheck(PRIMITIVE_MAP_CONSTRUCTOR);
      const run = yield* runCheck(check, root);

      const hidden = Array.findFirst(run.newViolations, (violation) => {
        return violation.subject === `${MAP}: demo/Hidden`;
      });

      assertSome(Option.map(hidden, Struct.pick(['fix', 'message'])), {
        fix: 'Name a module the installed package exports, or correct the specifier.',
        message: `${MAP} names the module demo/Hidden, which the package demo does not export.`,
      });
    });
  });

  it.effect('reports a checkout without node_modules alone, since every path of the map points into it', () => {
    return Effect.gen(function* () {
      const subjects = yield* subjectsIn({
        [MAP]: MAP_TEXT,
        'package.json': ROOT_MANIFEST,
      });

      assert.deepStrictEqual(subjects, ['node_modules']);
    });
  });

  it.effect('reports a missing map, and a map that names no path, module or command', () => {
    return Effect.gen(function* () {
      const missing = yield* subjectsIn({
        'node_modules/demo/package.json': DEMO_MANIFEST,
        'package.json': ROOT_MANIFEST,
      });

      const empty = yield* subjectsIn({
        ...REPOSITORY,
        [MAP]: 'Nothing here.\n',
      });

      assert.deepStrictEqual(missing, [MAP]);
      assert.deepStrictEqual(empty, [`${MAP}: no node_modules path`, `${MAP}: no module`, `${MAP}: no command`]);
    });
  });
});
