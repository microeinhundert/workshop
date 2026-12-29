import { Array, Function, HashMap, Match } from 'effect';

import type { ShaderFault } from '#src/features/shaders/model/shader-finding.ts';
import type { DeclaredName } from '#src/features/shaders/model/shader-names.ts';
import { afterGroup, placeAt, type ShaderReading, type ShaderSet } from '#src/features/shaders/model/shader-reading.ts';
import { type SourceText, tokenAt, tokenBefore } from '#src/features/sources/model/source-text.ts';

/**
 * The operators that step what stands beside them.
 */
const STEPS = ['++', '--'];

/**
 * The operators that write what stands before them.
 */
const WRITES = ['=', '+=', '-=', '*=', '/=', '%=', '&=', '|=', '^=', ...STEPS];

/**
 * The functions of HLSL that write their arguments.
 */
const WRITING_FUNCTIONS = ['frexp', 'modf', 'sincos'];

/**
 * The index after one step into what a name holds, a member or an element; the
 * index itself where none is taken there, nor past a bracket that nothing closes.
 */
const afterStep = (source: SourceText, index: number) => {
  return Match.value(tokenAt(source, index).text).pipe(
    Match.when('.', () => {
      return index + 2;
    }),
    Match.when('[', () => {
      return afterGroup(source, index);
    }),
    Match.orElse(Function.constant(index)),
  );
};

/**
 * The index after a name and what it reaches into: its members, its components and its elements.
 */
const afterAccess = (source: SourceText, index: number): number => {
  const next = afterStep(source, index);

  if (next === index) {
    return index;
  }

  return afterAccess(source, next);
};

/**
 * Whether the name at an index is written there: assigned to, whole or in part, or stepped.
 */
const isAssigned = (source: SourceText, index: number) => {
  const { text } = tokenAt(source, afterAccess(source, index + 1));

  return Array.contains(WRITES, text) || Array.contains(STEPS, tokenBefore(source, index).text);
};

/**
 * Whether a function leaves its arguments as they are: one of the stage's own, which take theirs by value, or one of
 * HLSL's that does not write them. What a function of the engine does to them, no text of the stage says.
 */
const keepsArguments = ({ declaredIn }: ShaderSet, { names }: ShaderReading, callee: string) => {
  const isIntrinsic = /^[a-z]/u.test(callee) && !Array.contains(WRITING_FUNCTIONS, callee);

  const isOwn = Array.some(names, ({ role, token }) => {
    return role === 'function' && token.text === callee;
  });

  return Array.some([HashMap.has(declaredIn, callee), isIntrinsic, isOwn], Function.identity);
};

/**
 * Whether the name at an index is handed whole to a function.
 */
const isArgument = (source: SourceText, index: number) => {
  return Array.contains(['(', ','], tokenBefore(source, index).text) && Array.contains([')', ','], tokenAt(source, index + 1).text);
};

/**
 * Whether a local handed whole to a function at an index has to stay as it is: the function may write it, or it is an
 * array, of which no gate without the engine shows whether the compiler hands a const one on.
 */
const isHandedOver = (set: ShaderSet, reading: ShaderReading, [name, index]: readonly [DeclaredName, number]) => {
  const { source } = reading;
  const isArray = tokenAt(source, name.index + 1).text === '[';
  const callee = tokenBefore(source, placeAt(reading, index).opener).text;

  if (!isArgument(source, index)) {
    return false;
  }

  return isArray || !keepsArguments(set, reading, callee);
};

/**
 * Whether anything after a local's declaration writes it.
 */
const isWritten = (set: ShaderSet, reading: ShaderReading, name: DeclaredName) => {
  const { source } = reading;
  const body = Array.range(name.index + 1, placeAt(reading, name.index).bodyEnd);

  return Array.some(body, (other) => {
    if (tokenAt(source, other).text !== name.token.text || tokenBefore(source, other).text === '.') {
      return false;
    }

    return isAssigned(source, other) || isHandedOver(set, reading, [name, other]);
  });
};

/**
 * Whether a name is a local that holds a value from its declaration on and is not `const`.
 */
const isWritable = (source: SourceText, { index, qualifiers, role }: DeclaredName) => {
  const isConst = Array.some(qualifiers, ({ text }) => {
    return text === 'const';
  });

  const holdsValue = tokenAt(source, afterAccess(source, index + 1)).text === '=';

  return Array.every([role === 'local', !isConst, holdsValue], Function.identity);
};

/**
 * Whether an HLSL text holds its functions whole: a text of the C++ that returns nothing
 * goes on in the one the C++ puts behind it, which may write what this one declares.
 */
const isWhole = ({ source, text }: ShaderReading) => {
  return (
    text.kind === 'file' ||
    Array.some(source.code, (token) => {
      return token.text === 'return';
    })
  );
};

/**
 * The locals with a value that nothing writes again and that are not `const`.
 */
export const writableLocals = (reading: ShaderReading, set: ShaderSet): readonly ShaderFault[] => {
  if (!isWhole(reading)) {
    return [];
  }

  return Array.flatMap(reading.names, (name) => {
    if (!isWritable(reading.source, name) || isWritten(set, reading, name)) {
      return [];
    }

    return [
      {
        message: `nothing writes \`${name.token.text}\` after this: declare it \`const\`, as the C++ does its locals.`,
        rule: 'local-const',
        token: name.token,
      },
    ];
  });
};
