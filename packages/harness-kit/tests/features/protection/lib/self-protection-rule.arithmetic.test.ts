import { assert, layer } from '@effect/vitest';
import { Array, Effect } from 'effect';

import { answerTo, bashIn, EMPTY_CONFIG, projectPolicies, protectedProject, refusals } from '#tests/helpers/protected-project.ts';
import { SESSION_STATE_LAYER } from '#tests/helpers/session-state.ts';

layer(SESSION_STATE_LAYER)('self-protection over arithmetic', (it) => {
  it.effect('refuses a substitution hidden in a value bash evaluates as arithmetic, which no parser expands', () => {
    return Effect.gen(function* () {
      const project = yield* protectedProject(EMPTY_CONFIG);
      const list = yield* projectPolicies(project);

      const commands = ["let 'a[$(id)]'", "x='a[$(id)]'; (( x ))", "declare -i n='a[$(id)]'", "typeset -i n='a[$(id)]'", "x='a[$(id)]'; [[ $x -eq 1 ]]", "printf -v 'a[$(id)]' %s 1", "unset 'a[$(id)]'", "read 'a[$(id)]' < /dev/null", "let 'a[`id`]'"];

      const refused = yield* refusals(list, project.root, commands);
      const answer = yield* answerTo(list, bashIn(project.root, "unset 'a[$(id)]'"));

      assert.deepStrictEqual(refused, Array.replicate(true, commands.length));
      assert.include(answer, 'evaluates as arithmetic');
    });
  });

  it.effect('lets arithmetic over plain values through', () => {
    return Effect.gen(function* () {
      const project = yield* protectedProject(EMPTY_CONFIG);
      const list = yield* projectPolicies(project);
      const commands = ['let i=i+1', 'x=1; (( x ))', 'unset a', 'declare -i n=2', 'echo "[$(date)]"'];

      const refused = yield* refusals(list, project.root, commands);

      assert.deepStrictEqual(refused, Array.replicate(false, commands.length));
    });
  });
});
