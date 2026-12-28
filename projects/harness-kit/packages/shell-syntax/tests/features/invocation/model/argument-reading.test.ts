import { assert, describe, it } from '@effect/vitest';
import { Array, Option } from 'effect';

import { type ArgumentGrammar, argumentGrammar, optionsNamed, readArguments } from '#src/features/invocation/model/argument-reading.ts';

/**
 * The options of a reading as `name` or `name=value`, and its operands.
 */
const summary = (words: readonly string[], grammar: ArgumentGrammar) => {
  const read = readArguments(words, grammar);

  return {
    operands: read.operands,
    options: Array.map(read.options, (option) => {
      return Option.match(option.value, {
        onNone: () => {
          return option.name;
        },
        onSome: (value) => {
          return `${option.name}=${value}`;
        },
      });
    }),
  };
};

describe('readArguments', () => {
  it('lets an option that takes a value consume the next word, or the `=` form of a long one', () => {
    assert.deepStrictEqual(summary(['-o', 'out', 'in', '--mode=x', '--name', 'y', 'more'], argumentGrammar(['-o', '--mode', '--name'])), {
      operands: ['in', 'more'],
      options: ['-o=out', '--mode=x', '--name=y'],
    });
  });

  it('reads an unknown dashed word as an option without a value, so the word after it is an operand', () => {
    assert.deepStrictEqual(summary(['-v', '--verbose', '--level=1', 'file'], argumentGrammar(['-o'])), {
      operands: ['file'],
      options: ['-v', '--verbose', '--level=1'],
    });
  });

  it('ends the options at `--`, whose following words are all operands', () => {
    assert.deepStrictEqual(summary(['-a', '--', '-o', 'x'], argumentGrammar(['-o'])), {
      operands: ['-o', 'x'],
      options: ['-a'],
    });
  });

  it('gives no value to a value option the words end before', () => {
    assert.deepStrictEqual(summary(['file', '-o'], argumentGrammar(['-o'])), {
      operands: ['file'],
      options: ['-o'],
    });
  });

  it('reads a short value option with its value attached only when the grammar attaches', () => {
    assert.deepStrictEqual(summary(['-XPATCH', 'x'], argumentGrammar(['-X'])), {
      operands: ['x'],
      options: ['-XPATCH'],
    });

    assert.deepStrictEqual(
      summary(
        ['-XPATCH', 'x'],
        argumentGrammar(['-X'], {
          attached: true,
        }),
      ),
      {
        operands: ['x'],
        options: ['-X=PATCH'],
      },
    );
  });

  it('reads a cluster letter by letter, the first letter that takes a value taking the rest or the next word', () => {
    const grammar = argumentGrammar(['-m', '-X'], {
      attached: true,
      clusters: true,
    });

    assert.deepStrictEqual(summary(['-am', 'msg', '-iX', 'PUT', '-iXPUT', '-Av'], grammar), {
      operands: [],
      options: ['-a', '-m=msg', '-i', '-X=PUT', '-i', '-X=PUT', '-A', '-v'],
    });
  });

  it('leaves the letters after a cluster value letter out of its value unless the grammar attaches', () => {
    assert.deepStrictEqual(
      summary(
        ['-iXPUT', 'next'],
        argumentGrammar(['-X'], {
          clusters: true,
        }),
      ),
      {
        operands: [],
        options: ['-i', '-X=next'],
      },
    );
  });

  it('reads the value only the own word of an option carries, wherever the option stands in a cluster', () => {
    const grammar = argumentGrammar(['-I'], {
      attached: true,
      clusters: true,
      ownValue: /^(?:d:.*|i.*|0x[\dA-F]+)/u,
    });

    assert.deepStrictEqual(summary(['-wd:Trace', '-dn', '-i', '-ni.bak', '-0xFFn', '-Id:in', 'file', '--', '-i.bak'], grammar), {
      operands: ['file', '-i.bak'],
      options: ['-w', '-d=:Trace', '-d', '-n', '-i', '-n', '-i=.bak', '-0=xFF', '-n', '-I=d:in'],
    });
  });

  it('stops at the first operand when the grammar says so, leaving every word from it on unread', () => {
    assert.deepStrictEqual(
      summary(
        ['-C', 'dir', '--no-pager', 'push', '-o', 'x'],
        argumentGrammar(['-C'], {
          stopsAtOperand: true,
        }),
      ),
      {
        operands: ['push', '-o', 'x'],
        options: ['-C=dir', '--no-pager'],
      },
    );
  });

  it('reads any number of options and operands', () => {
    const read = readArguments([...Array.replicate('-C', 100_000), 'dir', ...Array.replicate('file', 100_000)], argumentGrammar([]));

    assert.deepStrictEqual([read.options.length, read.operands.length], [100_000, 100_001]);
  });

  it('names the options given, in the order written', () => {
    const read = readArguments(['-t', 'a', '--target-directory=b', '-v'], argumentGrammar(['-t', '--target-directory']));

    assert.deepStrictEqual(
      Array.map(optionsNamed(read.options, ['-t', '--target-directory']), (option) => {
        return option.value;
      }),
      [Option.some('a'), Option.some('b')],
    );
  });
});
