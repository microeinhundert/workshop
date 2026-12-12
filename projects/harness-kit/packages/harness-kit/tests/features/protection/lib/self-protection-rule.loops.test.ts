import { assert, layer } from '@effect/vitest';
import { Effect } from 'effect';

import { answeredIn, EMPTY_CONFIG, expecting } from '#tests/helpers/protected-project.ts';
import { SESSION_STATE_LAYER } from '#tests/helpers/session-state.ts';

layer(SESSION_STATE_LAYER)('self-protection over a loop over the files a command lists', (it) => {
  it.effect('asks about a loop that writes each listed file, since the line does not name them', () => {
    return Effect.gen(function* () {
      const commands = ['for f in $(git grep -l foo); do rm "$f"; done', 'for f in $(git grep -l foo); do sed -i s/a/b/ "$f"; done', 'for f in $(git grep -l foo); do wc -l "$f" > "$f"; done', 'for f in $(git ls-files); do echo x | tee "$f"; done'];

      const found = yield* answeredIn(EMPTY_CONFIG, commands);

      assert.deepStrictEqual(found, expecting(commands, 'ask'));
    });
  });

  it.effect('allows a loop that only reads each listed file', () => {
    return Effect.gen(function* () {
      const commands = ['for f in $(git grep -l foo); do wc -l "$f"; done', 'for f in $(git grep -l foo); do echo "== $f"; git log --oneline -1 -- "$f" | head -1; done'];

      const found = yield* answeredIn(EMPTY_CONFIG, commands);

      assert.deepStrictEqual(found, expecting(commands, 'allow'));
    });
  });
});
