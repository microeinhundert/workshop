import { Array, Function, Match, Option, String } from 'effect';

import type { ShaderFault } from '#src/features/shaders/model/shader-finding.ts';
import { LONE_MACRO } from '#src/features/shaders/model/shader-names.ts';
import { afterGroup, type ShaderReading } from '#src/features/shaders/model/shader-reading.ts';
import { bodyStart } from '#src/features/shaders/model/statement-rules.ts';
import { type CodeToken, openerOf, type SourceText, tokenAt, tokenBefore } from '#src/features/sources/model/source-text.ts';
import type { SourceToken } from '#src/features/sources/model/source-tokens.ts';

/**
 * The tokens after which a block needs no empty line above it: it stands at the start of another or of a `case`, or
 * after a block, whose own empty line is asked for below it.
 */
const BLOCK_STARTS = ['', ':', '{', '}'];

/**
 * The tokens before which a block needs no empty line below it: the end of another, or of the text.
 */
const BLOCK_ENDS = ['', '}'];

/**
 * Whether an empty line stands between a token and the next one with its comments, those beside the first one aside.
 */
const isApart = ({ line, text }: SourceToken, after: CodeToken) => {
  const end = line + Array.length(String.split(text, '\n')) - 1;

  const next = Array.findFirst([...after.leading, after], (token) => {
    return token.line > end;
  });

  return Option.exists(next, (token) => {
    return token.line > end + 1;
  });
};

/**
 * The index a statement starts at whose first word stands at an
 * index: that of the macro or attribute before it, where one is.
 */
const statementStart = (source: SourceText, index: number): number => {
  const { text } = tokenBefore(source, index);

  if (LONE_MACRO.test(text)) {
    return statementStart(source, index - 1);
  }

  if (text !== ']') {
    return index;
  }

  return Option.match(openerOf(source, index - 1), {
    onNone: Function.constant(index),
    onSome: (opener) => {
      return statementStart(source, opener);
    },
  });
};

/**
 * The brace that opens the block of the word at an index, none where it has none
 * or goes on from another: an `else`, an `if` after one, or the `while` of a `do`.
 */
const blockAt = (source: SourceText, index: number): Option.Option<number> => {
  if (Array.contains([tokenAt(source, index).text, tokenBefore(source, index).text], 'else')) {
    return Option.none();
  }

  return Option.filter(bodyStart(source, index), (start) => {
    return tokenAt(source, start).text === '{';
  });
};

/**
 * The index the block of an `else` starts at: past the `if` it goes on with, or right after it.
 */
const elseStart = (source: SourceText, index: number) => {
  if (tokenAt(source, index + 1).text !== 'if') {
    return index + 1;
  }

  return afterGroup(source, index + 2);
};

/**
 * The index after the `while` at an index where it closes a `do`, the index itself where it opens a loop of its own.
 */
const afterLoop = (source: SourceText, index: number) => {
  const end = afterGroup(source, index + 1);

  if (tokenAt(source, end).text !== ';') {
    return index;
  }

  return end + 1;
};

/**
 * The index after a block that opens at an index, with every `else` and the `while` of a `do` that go on from it.
 */
const afterBlock = (source: SourceText, start: number): number => {
  const next = afterGroup(source, start);

  return Match.value(tokenAt(source, next).text).pipe(
    Match.when('else', () => {
      return afterBlock(source, elseStart(source, next));
    }),
    Match.when('while', () => {
      return afterLoop(source, next);
    }),
    Match.orElse(Function.constant(next)),
  );
};

/**
 * The word of a block with no empty line above it, none where one is there or none is needed.
 */
const crowdedAbove = (source: SourceText, index: number): Option.Option<ShaderFault> => {
  const start = statementStart(source, index);
  const before = tokenBefore(source, start);
  const token = tokenAt(source, index);

  const fault: ShaderFault = {
    message: `no empty line above this \`${token.text}\`: leave one between a block and the statement before it.`,
    rule: 'block-spacing',
    token,
  };

  return Option.liftPredicate(fault, () => {
    return !Array.contains(BLOCK_STARTS, before.text) && !isApart(before, tokenAt(source, start));
  });
};

/**
 * The end of a block with no empty line below it, none where one is there or none is needed.
 */
const crowdedBelow = (source: SourceText, block: number): Option.Option<ShaderFault> => {
  const next = afterBlock(source, block);
  const after = tokenAt(source, next);
  const token = tokenBefore(source, next);

  const fault: ShaderFault = {
    message: 'no empty line below this block: leave one between it and the statement after it.',
    rule: 'block-spacing',
    token,
  };

  return Option.liftPredicate(fault, () => {
    return !Array.contains(BLOCK_ENDS, after.text) && !isApart(token, after);
  });
};

/**
 * The blocks with no empty line between them and the statement above
 * or below. A plain string of the C++ has no lines to leave empty.
 */
export const crowdedBlocks = ({ source, text }: ShaderReading): readonly ShaderFault[] => {
  const hasLines = text.kind !== 'string';

  const faults = Array.flatMap(source.code, (_token, index) => {
    return Option.match(blockAt(source, index), {
      onNone: Function.constant([]),
      onSome: (block) => {
        return [crowdedAbove(source, index), crowdedBelow(source, block)];
      },
    });
  });

  return Array.filter(Array.getSomes(faults), Function.constant(hasLines));
};
