import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { CheckIdSchema } from '@microeinhundert/workspace-checks';
import { Effect } from 'effect';

import { STYLESHEET_COMMENTS_CONSTRUCTOR } from '#src/features/workspace/lib/stylesheet-comments-constructor.ts';
import { newViolations } from '#tests/helpers/new-violations.ts';

layer(NodeServices.layer)('Stylesheet comments', (it) => {
  it.effect('reports each comment of a stylesheet in another form, and reads no other file and no vendored skill', () => {
    return Effect.gen(function* () {
      const violations = yield* newViolations(STYLESHEET_COMMENTS_CONSTRUCTOR, {
        '.agents/skills/vendored/page.css': '/* Theirs. */\n',
        'package.json': {
          name: 'root',
        },
        'skills-lock.json': {
          skills: {
            vendored: {},
          },
        },
        'src/button.css': '/**\n * A button.\n */\n.button {\n  color: red; /* Loud. */\n}\n',
        'src/button.ts': '/* A button. */\n',
      });

      assert.deepStrictEqual(violations, [
        {
          entry: CheckIdSchema.make('stylesheet-comments'),
          fix: 'Write it as a TypeScript doc comment: `/**` and ` */` alone on their lines, each line of text after ` * `.',
          message: 'The comment on line 5 of src/button.css does not take the form of a TypeScript doc comment.',
          subject: 'src/button.css:5',
        },
      ]);
    });
  });
});
