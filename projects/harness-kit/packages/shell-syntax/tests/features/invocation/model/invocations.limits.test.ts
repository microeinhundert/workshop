import { assert, describe, it } from '@effect/vitest';
import { Array, Option, pipe, Result, String } from 'effect';

import { commandLineWalk, fileRedirections, invocations, possibleWalk } from '#src/features/invocation/model/invocations.ts';
import { parse } from '#src/features/parser/model/parse.ts';
import { emptySpanAt } from '#src/features/syntax/model/span.ts';
import { AndOr, Group, Pipeline, Script, Statement } from '#src/features/syntax/model/syntax-tree.ts';
import { engineLimit } from '#src/features/syntax/model/thrown-error.ts';
import { TEST_LOCATION } from '#tests/helpers/invocation-summary.ts';

/**
 * Where the parts of a script made without a text stand.
 */
const NOWHERE = emptySpanAt(0);

/**
 * A script that runs the given one in a group.
 */
const grouped = (body: Script) => {
  const group = Group.make({
    body,
    redirections: [],
    span: NOWHERE,
  });

  const pipeline = Pipeline.make({
    commands: [group],
    negated: false,
    pipes: [],
    span: NOWHERE,
  });

  const list = AndOr.make({
    operators: [],
    pipelines: [pipeline],
    span: NOWHERE,
  });

  const statement = Statement.make({
    background: false,
    body: list,
    span: NOWHERE,
  });

  return Script.make({
    span: NOWHERE,
    statements: [statement],
  });
};

/**
 * How deep a script is nested that no walk gets to the bottom of: five times the depth at which each of them meets the
 * engine's limit (2,000), and no more, since making the levels is most of the test's work.
 */
const BOTTOMLESS_DEPTH = 10_000;

/**
 * A script nested deeper than any call stack holds, made as a tree, since the parser would stop on such a text.
 */
const bottomless = () => {
  return Array.reduce(Array.range(1, BOTTOMLESS_DEPTH), parse('ls').script, grouped);
};

/**
 * The limit of the engine a function stops on, if it stops on one.
 */
const limitMetBy = (walk: () => object) => {
  return pipe(Result.try(walk), Result.getFailure, Option.flatMap(engineLimit));
};

describe('A walk of a line past a limit', () => {
  it('throws what engineLimit tells from a defect, whichever walk it is, rather than giving a line that runs nothing', () => {
    const script = bottomless();

    const stopped = Array.map([commandLineWalk, possibleWalk, invocations, fileRedirections], (walk) => {
      return limitMetBy(() => {
        return walk(script, TEST_LOCATION);
      });
    });

    assert.deepStrictEqual(Array.map(stopped, Option.isSome), [true, true, true, true]);
  });

  it('finds what a line nests as deeply as the walk it replaced did', () => {
    const lost = Array.filter([100, 200, 300, 340], (depth) => {
      const { script } = parse(pipe('{ ', String.repeat(depth), String.concat('ls'), String.concat(pipe('; }', String.repeat(depth)))));

      return invocations(script, TEST_LOCATION).length !== 1;
    });

    assert.deepStrictEqual(lost, []);
  });
});
