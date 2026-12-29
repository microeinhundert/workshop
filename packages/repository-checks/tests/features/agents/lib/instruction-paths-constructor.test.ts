import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { unindent } from '@microeinhundert/effect-kit';
import { CheckIdSchema } from '@microeinhundert/workspace-checks';
import { runCheck, temporaryRepository } from '@microeinhundert/workspace-checks/testing';
import { Array, Effect } from 'effect';

import { INSTRUCTION_PATHS_CONSTRUCTOR } from '#src/features/agents/lib/instruction-paths-constructor.ts';
import { builtCheck } from '#tests/helpers/built-check.ts';

/**
 * How to repair a path that leads nowhere.
 */
const FIX = 'Name a path that exists, from the repository root or from a folder above the document, or take the sentence out.';

layer(NodeServices.layer)('Instruction paths', (it) => {
  it.effect('reports a path to instructions that leads nowhere, a placeholder that no folder fills included', () => {
    return Effect.gen(function* () {
      const root = yield* temporaryRepository({
        'AGENTS.md': unindent`
          # Instructions

          Read \`docs/agents/gone.md\` and \`projects/<project>/.agents/rules/\`, then \`docs/conventions/*.txt\`.
        `,
        'docs/conventions/tests.md': '# Tests\n',
        'package.json': {
          name: 'root',
        },
        'projects/kit/AGENTS.md': '# Kit\n',
      });

      const check = yield* builtCheck(INSTRUCTION_PATHS_CONSTRUCTOR);
      const run = yield* runCheck(check, root);

      assert.deepStrictEqual(run.newViolations, [
        {
          entry: CheckIdSchema.make('instruction-paths'),
          fix: FIX,
          message: 'Line 3 of AGENTS.md names `docs/agents/gone.md`, which does not exist.',
          subject: 'AGENTS.md:3',
        },
        {
          entry: CheckIdSchema.make('instruction-paths'),
          fix: FIX,
          message: 'Line 3 of AGENTS.md names `projects/<project>/.agents/rules/`, which does not exist.',
          subject: 'AGENTS.md:3',
        },
        {
          entry: CheckIdSchema.make('instruction-paths'),
          fix: FIX,
          message: 'Line 3 of AGENTS.md names `docs/conventions/*.txt`, which does not exist.',
          subject: 'AGENTS.md:3',
        },
      ]);
    });
  });

  it.effect('passes a file, a folder, a section, a line, a filled placeholder, a path from the project of the document, and a path of another kind', () => {
    return Effect.gen(function* () {
      const root = yield* temporaryRepository({
        'AGENTS.md': unindent`
          # Instructions

          Read \`docs/conventions/tests.md\`, \`docs/conventions/\`, \`docs/conventions/tests.md#tests\`, \`docs/conventions/tests.md:1\`, \`docs/conventions/tests.md:1-12\`, \`projects/<project>/AGENTS.md\`, \`projects/*/docs/**\` and \`docs/conventions/<topic>.md\`.

          Not \`docs/internals/of-another-repository.md\` or \`docs/agents/{a,b}.md\`.
        `,
        'docs/conventions/tests.md': '# Tests\n',
        'package.json': {
          name: 'root',
        },
        'projects/kit/AGENTS.md': '# Kit\n\nRead `docs/agents/gates.md`.\n',
        'projects/kit/docs/agents/gates.md': '# Gates\n',
      });

      const check = yield* builtCheck(INSTRUCTION_PATHS_CONSTRUCTOR);
      const run = yield* runCheck(check, root);

      assert.deepStrictEqual(run.newViolations, []);
    });
  });

  it.effect('reports a file of a workspace that leads nowhere, once, in any document but an example', () => {
    return Effect.gen(function* () {
      const gone = '# Rules\n\nAs in `src/lint/gone.ts` and `tests/gone.test.ts:3`, not `src/lint/rule.ts`.\n';

      const root = yield* temporaryRepository({
        'AGENTS.md': '# Instructions\n\nRead `projects/kit/docs/gone.md`.\n',
        'package.json': {
          name: 'root',
        },
        'packages/lint/CHANGELOG.md': gone,
        'packages/lint/docs/writing-rules.md': gone,
        'packages/lint/README.md': gone,
        'packages/lint/src/lint/rule.ts': 'export {};\n',
        'packages/lint/tests/rule.test.ts': 'export {};\n',
        'projects/kit/AGENTS.md': '# Kit\n\nThe engine has its `packages/engine/tooling/engine.ts`.\n',
        'projects/kit/apps/docs/content/docs/index.mdx': '# Kit\n\nWrite `apps/gone.ts`.\n',
        'projects/kit/docs/research/linters.md': '# Linters\n\nIt reads `src/first.cpp`.\n',
        'projects/kit/packages/engine/tooling/engine.ts': 'export {};\n',
      });

      const check = yield* builtCheck(INSTRUCTION_PATHS_CONSTRUCTOR);
      const run = yield* runCheck(check, root);

      assert.deepStrictEqual(
        Array.map(run.newViolations, ({ message }) => {
          return message;
        }),
        [
          'Line 3 of AGENTS.md names `projects/kit/docs/gone.md`, which does not exist.',
          'Line 3 of packages/lint/docs/writing-rules.md names `src/lint/gone.ts`, which does not exist.',
          'Line 3 of packages/lint/docs/writing-rules.md names `tests/gone.test.ts:3`, which does not exist.',
        ],
      );
    });
  });
});
