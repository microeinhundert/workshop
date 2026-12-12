import { assert, layer } from '@effect/vitest';
import { Effect, Option } from 'effect';

import { answeredIn, bashIn, EMPTY_CONFIG, expecting, projectPolicies, protectedProject, questionTo } from '#tests/helpers/protected-project.ts';
import { SESSION_STATE_LAYER } from '#tests/helpers/session-state.ts';

layer(SESSION_STATE_LAYER)('self-protection over a variable the line assigns', (it) => {
  it.effect('asks about a variable the line assigns a value with a blank or a loop list, and says to write the path out', () => {
    return Effect.gen(function* () {
      const commands = ['f="docs/a b.md" && cp "$f" out/', 'f=\'docs/a b.md\' && cp "$f" out/', 'for f in a.md b.md; do cp "$f" "$f.bak"; done', 'f=out.txt cp a.txt "$f"'];
      const found = yield* answeredIn(EMPTY_CONFIG, commands);
      const project = yield* protectedProject(EMPTY_CONFIG);
      const list = yield* projectPolicies(project);
      const asked = yield* questionTo(list, bashIn(project.root, 'f="docs/a b.md" && cp "$f" out/'));
      const question = Option.getOrThrow(asked);

      assert.deepStrictEqual(found, expecting(commands, 'ask'));
      assert.include(question, '(`$f` holds no value harness-kit can read off the line; write the path out)');
    });
  });

  it.effect('lets a variable the line assigns a plain value through', () => {
    return Effect.gen(function* () {
      const commands = ['f=out.txt; cp a.txt "$f"', 'F=/tmp/wr.bak && cp /tmp/x/wr.bak $F', 'export F=/tmp/wr.bak && cp /tmp/x/wr.bak "$F"', 'd=/tmp/x; f="$d/out.txt"; cp a.txt "$f"', 'local f=out.txt; cp a.txt "$f"'];
      const found = yield* answeredIn(EMPTY_CONFIG, commands);

      assert.deepStrictEqual(found, expecting(commands, 'allow'));
    });
  });
});
