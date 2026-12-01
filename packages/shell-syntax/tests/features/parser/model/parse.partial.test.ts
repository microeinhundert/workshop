import { assert, describe, it } from '@effect/vitest';
import { Array, pipe, Schema, String, Struct } from 'effect';

import { parse } from '#src/features/parser/model/parse.ts';
import { Partial } from '#src/features/syntax/model/parse-result.ts';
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
    assert.deepStrictEqual(failuresOf(source), ['The command is nested too deeply to parse.']);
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
