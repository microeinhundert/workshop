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
  'changed-names-are-there': true,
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
  'head-in-group': true,
  'kept-empty-in-order': true,
  'known-names': true,
  'lane-group': true,
  'laser-lane': true,
  'look-is-set': true,
  'no-empty-object': true,
  'one-act-id': true,
  'one-clip-id': true,
  'one-confetti-shot': true,
  'one-lane-id': true,
  'one-lane-per-effect': true,
  'one-name-once': true,
  'onsets-in-order': true,
  'palette-names': true,
  'picture-budget': true,
  'position-has-group': true,
  'position-is-still': true,
  'reaction-has-light': true,
  'removed-names-are-gone': true,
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

/**
 * The text of the three documents that state the rules: how a file is read, what it means and how it is changed.
 */
const readRules = Effect.gen(function* () {
  const reading = yield* packageText('READING.md');
  const specification = yield* packageText('SPECIFICATION.md');
  const writing = yield* packageText('WRITING.md');

  return Array.join([reading, specification, writing], '\n');
});

layer(NodeServices.layer)('The documents of the format', (it) => {
  it.effect('state every rule once', () => {
    return Effect.gen(function* () {
      const text = yield* readRules;
      const stated = statedRules(text);

      assert.deepStrictEqual(Array.dedupe(stated), stated);
    });
  });

  it.effect('state each rule that a document is refused by', () => {
    return Effect.gen(function* () {
      const text = yield* readRules;

      assert.includeMembers(statedRules(text), Record.keys(REFUSING_RULES.entries));
    });
  });

  it.effect('state each rule that a worked moment shows', () => {
    return Effect.gen(function* () {
      const text = yield* readRules;
      const { Acts, Grid, Heads } = yield* readMoments;

      const shown = Array.flatMap([...Acts, ...Grid, ...Heads], ({ Rules }) => {
        return Rules;
      });

      assert.includeMembers(statedRules(text), shown);
    });
  });

  it.effect('state each rule that they refer to', () => {
    return Effect.gen(function* () {
      const text = yield* readRules;

      assert.includeMembers(statedRules(text), ruleNames(text));
    });
  });
});
