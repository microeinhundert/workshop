import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { Array, Effect, FileSystem, Filter, Path, pipe, Result, String } from 'effect';

import { Springs } from '#src/shared/ui/motion/springs.ts';
import { stylesheetRules } from '#tests/helpers/stylesheet-rules.ts';

/**
 * Every rule that styles an ending state (`[data-ending-style]`) and the transition it sets, each as its stylesheet,
 * its selector and its declarations.
 */
const endingStateRules = Effect.map(
  stylesheetRules,
  Array.filter((rule) => {
    return pipe(rule.selector, String.includes('data-ending-style')) && pipe(rule.declarations, String.includes('transition'));
  }),
);

layer(NodeServices.layer)('Leave motion', (it) => {
  it.effect('finds the ending states of the Studio to check', () => {
    return Effect.gen(function* () {
      const rules = yield* endingStateRules;

      assert.isAbove(rules.length, 0);
    });
  });

  it.effect('closes every surface on the leave timing rather than on a spring', () => {
    return Effect.gen(function* () {
      const rules = yield* endingStateRules;

      const onSprings = Array.filterMap(rules, (rule) => {
        return pipe(
          rule,
          Filter.fromPredicate(({ declarations }) => {
            return pipe(declarations, String.includes('--spring-'));
          }),
          Result.map(({ path, selector }) => {
            return `${path}: ${selector}`;
          }),
        );
      });

      assert.deepStrictEqual(onSprings, []);
    });
  });

  it.effect('runs the leave timing faster than every spring it follows', () => {
    return Effect.sync(() => {
      const springs = [Springs.timing('snappy'), Springs.timing('bouncy'), Springs.timing('smooth')];

      assert.isTrue(
        Array.every(springs, (spring) => {
          return Springs.LEAVE.duration < spring.duration;
        }),
      );
    });
  });

  it.effect('sets the CSS leave timing to the timing the motion of the components runs on', () => {
    return Effect.gen(function* () {
      const fileSystem = yield* FileSystem.FileSystem;
      const path = yield* Path.Path;
      const tokens = yield* fileSystem.readFileString(path.join(import.meta.dirname, '../../../../src/shared/ui/styles/tokens.module.css'));

      assert.deepStrictEqual(/--motion-leave:\s*([^;]+);/u.exec(tokens)?.[1], `${Springs.LEAVE.duration}ms ${Springs.LEAVE.easing}`);
    });
  });
});
