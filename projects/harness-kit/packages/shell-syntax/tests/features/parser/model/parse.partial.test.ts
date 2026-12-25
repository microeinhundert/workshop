import { assert, describe, it } from '@effect/vitest';
import { Array, Option, pipe, Schema, String, Struct } from 'effect';

import { parse, type ParseOptions } from '#src/features/parser/model/parse.ts';
import { type ParseResult, Partial } from '#src/features/syntax/model/parse-result.ts';
import { makeMeter } from '#src/features/syntax/model/work-meter.ts';
import { summarize } from '#tests/helpers/invocation-summary.ts';

/**
 * The failures of a text the parser cannot read completely, or none for a text it reads.
 */
const syntaxFailures = (source: string) => {
  const result = parse(source);

  if (!Schema.is(Partial)(result)) {
    return [];
  }

  return result.failures;
};

/**
 * The failure messages of a text the parser cannot read completely, or none for a text it reads.
 */
const failuresOf = (source: string) => {
  return Array.map(syntaxFailures(source), Struct.get('message'));
};

/**
 * Options whose meter stops the parser on an error of its own, as a defect of the parser would.
 */
const BROKEN_OPTIONS: ParseOptions = {
  backticks: 'substitution',
  meter: makeMeter({
    isTimeUp: () => {
      return Option.getOrThrow(Option.none<boolean>());
    },
    work: 1_000_000,
  }),
};

/**
 * Why the parse of a text stopped before its end, as its kind and problem; none where it did not.
 */
const stopOf = (result: ParseResult) => {
  return pipe(
    Option.liftPredicate(result, Schema.is(Partial)),
    Option.flatMap(Struct.get('stop')),
    Option.map(({ kind, problem }) => {
      return [kind, problem];
    }),
  );
};

describe('parse: text it cannot read completely', () => {
  it.each([
    {
      message: 'The single quote that starts here is never closed.',
      source: "git commit -m 'fix",
    },
    {
      message: 'The double quote that starts here is never closed.',
      source: 'git commit -m "fix',
    },
    {
      message: 'The ANSI-C quote that starts here is never closed.',
      source: "echo $'fix",
    },
    {
      message: 'The backtick that starts here is never closed.',
      source: 'echo `git push',
    },
    {
      message: 'The $( that starts here is never closed.',
      source: 'echo $(git push',
    },
    {
      message: 'The <( that starts here is never closed.',
      source: 'diff <(git show',
    },
    {
      message: 'The ${ that starts here is never closed.',
      source: 'echo ${HOME',
    },
    {
      message: 'The ${ that starts here is never closed.',
      source: 'echo ${ git push',
    },
    {
      message: 'The $(( that starts here is never closed.',
      source: 'echo $((1 + 2',
    },
    {
      message: 'Expected `fi` to close the `if`.',
      source: 'if true; then git push',
    },
    {
      message: 'Expected `done` to close the `while`.',
      source: 'while true; do git push',
    },
    {
      message: 'Expected `)` to close the `(`.',
      source: '(git push',
    },
    {
      message: 'Expected `}` to close the `{`.',
      source: '{ git push;',
    },
    {
      message: 'Expected `)` to close the array value.',
      source: 'x=(a b',
    },
    {
      message: 'Expected `)` to close the array value.',
      source: 'x=(a; b)',
    },
    {
      message: 'Expected `esac` to close the `case`.',
      source: 'case x in a) git push;;',
    },
    {
      message: 'No command starts with this token here.',
      source: 'git push )',
    },
    {
      message: 'No command starts with this token here.',
      source: 'fi',
    },
    {
      message: 'Expected a word after the redirection.',
      source: 'git push >',
    },
    {
      message: 'Expected a command.',
      source: 'git push |',
    },
    {
      message: 'Expected `;`, `&` or a newline after the command.',
      source: '(a) b',
    },
  ])('$source gives a Partial result: $message', ({ message, source }) => {
    const result = parse(source);

    assert.strictEqual(result._tag, 'Partial');
    assert.strictEqual(result.source, source);
    assert.include(failuresOf(source), message);
  });

  it('keeps what it recovered, so the commands before the failure still show', () => {
    assert.deepStrictEqual(
      Array.map(summarize("git push --force; git commit -m 'unfinished"), ({ command }) => {
        return command;
      }),
      ['git push --force', 'git commit -m unfinished'],
    );
  });

  it('never throws, even on text nested too deeply to parse', () => {
    const source = pipe('$(', String.repeat(20_000), String.concat('x'), String.concat(pipe(')', String.repeat(20_000))));
    const result = parse(source);

    assert.strictEqual(result._tag, 'Partial');
    assert.strictEqual(result.source, source);
    assert.deepStrictEqual(failuresOf(source), ['The command nests too deeply or grows too long to parse.']);
  });

  it('tells a text it stopped on from one it read to the end, and a limit of the engine from a defect', () => {
    const unread = parse('echo "a');
    const deep = parse(pipe('$(', String.repeat(20_000)));
    const longDelimiter = parse(`cat <<${pipe('E', String.repeat(40_000))}\nx\n`);
    const defect = parse(pipe('ls; ', String.repeat(100)), BROKEN_OPTIONS);

    assert.deepStrictEqual(Array.map([unread, deep, longDelimiter, defect], stopOf), [
      Option.none(),
      Option.some(['limit', 'RangeError: Maximum call stack size exceeded']),
      Option.some(['limit', 'SyntaxError: Regular expression too large']),
      Option.some(['defect', 'Error: getOrThrow called on a None']),
    ]);
  });

  it.each([
    {
      opener: '$(',
      source: 'echo $(git push',
    },
    {
      opener: '<(',
      source: 'diff <(git show',
    },
    {
      opener: '${ ',
      source: 'echo ${ git push',
    },
    {
      opener: '${|',
      source: 'echo ${| git push',
    },
  ])('points the failure of a $opener that never closes at its opener', ({ opener, source }) => {
    const starts = Array.map(syntaxFailures(source), ({ span }) => {
      return span.start;
    });

    assert.deepStrictEqual(starts, [5]);
    assert.strictEqual(pipe(source, String.slice(5, 5 + opener.length)), opener);
  });

  it('reads an empty text as an empty script', () => {
    assert.deepStrictEqual(parse('')._tag, 'Parsed');
    assert.deepStrictEqual(parse('  \n# only a comment\n').script.statements, []);
  });
});
