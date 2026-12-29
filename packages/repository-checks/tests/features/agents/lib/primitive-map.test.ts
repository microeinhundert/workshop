import { assert, describe, it } from '@effect/vitest';
import { unindent } from '@microeinhundert/effect-kit';
import { Option } from 'effect';

import { READ_ONLY_COMMAND } from '#src/features/agents/lib/primitive-map-constructor.ts';
import { exportsAdmit, mapCommands, mapPaths, mapSpecifiers, parseSpecifier, tasksWithoutModules } from '#src/features/agents/lib/primitive-map.ts';

/**
 * Fenced blocks with and without language tags.
 */
const COMMANDS = unindent`
  \`\`\`sh
  grep -n x a.ts
  \`\`\`

  \`\`\`bash
    find src -maxdepth 1
  \`\`\`

  \`\`\`
  sed -n 1,2p b.ts
  \`\`\`

`;

/**
 * A map with one task and module names before and after it.
 */
const SAMPLE = unindent`
  Intro with \`node_modules/effect/src/\` and \`node_modules/effect/src/<Module>.ts\`.

  - **Absence**
    - Modules to check: \`effect/Option\`, \`@effect/platform-node\`
    - Where: \`node_modules/effect/AGENTS.md\`

  After the map, \`effect/Ignored\` is not a module to check.
`;

describe('Primitive map', () => {
  it('reads the checkable paths of the map and leaves out placeholders', () => {
    assert.deepStrictEqual(mapPaths(SAMPLE), ['node_modules/effect/src/', 'node_modules/effect/AGENTS.md']);
  });

  it('reads the specifiers of the modules lines only', () => {
    assert.deepStrictEqual(mapSpecifiers(SAMPLE), ['effect/Option', '@effect/platform-node']);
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
    assert.deepStrictEqual(Option.getOrUndefined(parseSpecifier('@effect/platform-node/NodeHttpServer/layer')), {
      packageName: '@effect/platform-node',
      subpath: 'NodeHttpServer/layer',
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
});
