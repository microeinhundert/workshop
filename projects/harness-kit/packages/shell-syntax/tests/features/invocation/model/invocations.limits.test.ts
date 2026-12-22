import { assert, describe, it } from '@effect/vitest';
import { Array, Function, pipe, Result, String } from 'effect';

import { commandLineWalk, fileRedirections, invocations, possibleWalk } from '#src/features/invocation/model/invocations.ts';
import { parse } from '#src/features/parser/model/parse.ts';
import { emptySpanAt } from '#src/features/syntax/model/span.ts';
import { AndOr, Group, Pipeline, Script, Statement } from '#src/features/syntax/model/syntax-tree.ts';
import { exceedsLimits } from '#src/features/syntax/model/thrown-error.ts';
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
 * A script nested deeper than any call stack holds, made as a tree, since the parser would stop on such a text.
 */
const bottomless = () => {
  return Array.reduce(Array.range(1, 100_000), parse('ls').script, grouped);
};

/**
 * Whether what the function throws, if anything, is a limit the line exceeds; none thrown is no limit either.
 */
const stopsOnLimit = (walk: () => object) => {
  return Result.match(Result.try(walk), {
    onFailure: exceedsLimits,
    onSuccess: Function.constFalse,
  });
};

describe('A walk of a line past a limit', () => {
  it('throws what exceedsLimits tells from a defect, whichever walk it is, rather than giving a line that runs nothing', () => {
    const script = bottomless();

    const stopped = Array.map([commandLineWalk, possibleWalk, invocations, fileRedirections], (walk) => {
      return stopsOnLimit(() => {
        return walk(script, TEST_LOCATION);
      });
    });

    assert.deepStrictEqual(stopped, [true, true, true, true]);
  });

  it('tells a text that grows past what a string holds from a defect, too, also behind an error that names it as its cause', () => {
    // The engine refuses a length past a string's before it makes one, so nothing is built here.
    const tooLong = Result.match(
      Result.try(() => {
        return pipe('x', String.repeat(2 ** 30));
      }),
      {
        onFailure: Function.identity,
        onSuccess: Function.identity,
      },
    );

    const wrapped = new Error('a check overflowed', {
      cause: tooLong,
    });

    const defect = new Error('a defect', {
      cause: new Error('another'),
    });

    assert.deepStrictEqual(Array.map([tooLong, wrapped, defect, 'a text'], exceedsLimits), [true, true, false, false]);
  });

  it('finds what a line nests as deeply as the walk it replaced did', () => {
    const lost = Array.filter([100, 200, 300, 340], (depth) => {
      const { script } = parse(pipe('{ ', String.repeat(depth), String.concat('ls'), String.concat(pipe('; }', String.repeat(depth)))));

      return invocations(script, TEST_LOCATION).length !== 1;
    });

    assert.deepStrictEqual(lost, []);
  });
});
