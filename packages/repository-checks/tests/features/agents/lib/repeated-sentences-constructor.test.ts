import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { unindent } from '@microeinhundert/effect-kit';
import { CheckIdSchema } from '@microeinhundert/workspace-checks';
import { runCheck, temporaryRepository } from '@microeinhundert/workspace-checks/testing';
import { Effect } from 'effect';

import { REPEATED_SENTENCES_CONSTRUCTOR } from '#src/features/agents/lib/repeated-sentences-constructor.ts';
import { builtCheck } from '#tests/helpers/built-check.ts';

layer(NodeServices.layer)('Repeated sentences', (it) => {
  it.effect('reports a sentence that two instruction files hold, however each marks it up, once with every place', () => {
    return Effect.gen(function* () {
      const root = yield* temporaryRepository({
        'docs/agents/tools.md': unindent`
          # Tools

          - **The server.** Stop a \`server\` once you have looked at [what it shows](../servers.md) on the page.
        `,
        'package.json': {
          name: 'root',
        },
        'projects/kit/AGENTS.md': unindent`
          # Kit

          Short. stop a server once you have looked at what it shows on the page. Another one.
        `,
      });

      const check = yield* builtCheck(REPEATED_SENTENCES_CONSTRUCTOR);
      const run = yield* runCheck(check, root);

      assert.deepStrictEqual(run.newViolations, [
        {
          entry: CheckIdSchema.make('repeated-sentences'),
          fix: 'Keep the sentence in the file that owns the rule, the workspace level for one that holds for every project, and point to it from the others.',
          message: 'One sentence stands in docs/agents/tools.md:3, projects/kit/AGENTS.md:3: "Stop a server once you have looked at what it shows on the page."',
          subject: 'docs/agents/tools.md:3',
        },
      ]);
    });
  });

  it.effect('passes a short sentence, one repeated in a single file, code, frontmatter, the opening of a nested AGENTS.md and a document that instructs no agent', () => {
    return Effect.gen(function* () {
      const document = unindent`
        ---
        tools: Read, Grep, Glob, SendMessage, a_server_with_a_long_name, another_server_with_a_long_name
        ---

        # Kit

        These instructions add to the root \`AGENTS.md\` and the project's \`AGENTS.md\`, which every project follows.

        Run the tests.

        ~~~sh
        npm run -s a-script-with-a-long-name --prefix packages/a-package-with-a-long-name
        ~~~
      `;

      const root = yield* temporaryRepository({
        'docs/guide.md': 'A document for people may say again what an instruction file says to an agent.\n',
        'package.json': {
          name: 'root',
        },
        'projects/kit/AGENTS.md': `${document}\nA rule that one file says twice stays the business of that one file alone. A rule that one file says twice stays the business of that one file alone.\n`,
        'projects/other/AGENTS.md': `${document}\nA document for people may say again what an instruction file says to an agent.\n`,
      });

      const check = yield* builtCheck(REPEATED_SENTENCES_CONSTRUCTOR);
      const run = yield* runCheck(check, root);

      assert.deepStrictEqual(run.newViolations, []);
    });
  });
});
