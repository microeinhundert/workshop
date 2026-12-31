import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { LookupTable } from '@microeinhundert/effect-kit';
import { Array, Effect, Record, String } from 'effect';

import type { Rule } from '#src/shared/model/refusal.ts';
import { readMoments } from '#tests/helpers/moments.ts';
import { packageText } from '#tests/helpers/package-files.ts';

/**
 * Every rule that a Schema refuses a document by: the type check asks for each.
 */
const REFUSING_RULES = LookupTable.make<Rule, true>({
  'acts-length': true,
  'anchors-in-order': true,
  'clip-count': true,
  'clip-crossing': true,
  'clip-in-show': true,
  'clip-resync': true,
  'clips-in-order': true,
  'cut-has-no-fade': true,
  'drop-in-phrase': true,
  'drop-lift': true,
  'fades-in-clip': true,
  'grid-tempo': true,
  'known-names': true,
  'lane-group': true,
  'laser-lane': true,
  'no-empty-object': true,
  'one-act-id': true,
  'one-clip-id': true,
  'one-confetti-shot': true,
  'one-lane-per-effect': true,
  'one-name-once': true,
  'onsets-in-order': true,
  'palette-names': true,
  'picture-budget': true,
  'reaction-has-light': true,
  'same-track': true,
  'slow-energy': true,
  'small-numbers': true,
  'sound-length': true,
  'sound-start': true,
  'step-has-phaser': true,
});

/**
 * The names of rules in a text, which stand there in bold.
 */
const ruleNames = (text: string) => {
  return Array.flatMap([...String.matchAll(text, /\*\*(?<rule>[a-z-]+)\*\*/gu)], ({ groups }) => {
    return Array.fromNullishOr(groups?.rule);
  });
};

/**
 * The rules that the specification states: the names that a point of a list begins with.
 */
const statedRules = (specification: string) => {
  const points = Array.filter(String.split(specification, '\n'), String.startsWith('- **'));

  return Array.flatMap(points, (point) => {
    const [names] = String.split(point, ': ');

    return ruleNames(names);
  });
};

layer(NodeServices.layer)('The specification', (it) => {
  it.effect('states every rule once', () => {
    return Effect.gen(function* () {
      const text = yield* packageText('SPECIFICATION.md');
      const stated = statedRules(text);

      assert.deepStrictEqual(Array.dedupe(stated), stated);
    });
  });

  it.effect('states each rule that a document is refused by', () => {
    return Effect.gen(function* () {
      const text = yield* packageText('SPECIFICATION.md');

      assert.includeMembers(statedRules(text), Record.keys(REFUSING_RULES.entries));
    });
  });

  it.effect('states each rule that a worked moment shows', () => {
    return Effect.gen(function* () {
      const text = yield* packageText('SPECIFICATION.md');
      const { Acts, Grid, Heads } = yield* readMoments();

      const shown = Array.flatMap([...Acts, ...Grid, ...Heads], ({ Rules }) => {
        return Rules;
      });

      assert.includeMembers(statedRules(text), shown);
    });
  });

  it.effect('states each rule that it refers to', () => {
    return Effect.gen(function* () {
      const text = yield* packageText('SPECIFICATION.md');

      assert.includeMembers(statedRules(text), ruleNames(text));
    });
  });
});
