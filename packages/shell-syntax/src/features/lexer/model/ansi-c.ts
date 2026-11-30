import { Array, Function, HashMap, Number, Option, pipe, String } from 'effect';

/**
 * The single-character escapes of ANSI-C quoting, by the character after the backslash, and the characters they stand
 * for.
 */
const CHARACTER_ESCAPES = HashMap.make(['"', '"'], ["'", "'"], ['?', '?'], ['\\', '\\'], ['a', '\u0007'], ['b', '\b'], ['e', '\u001B'], ['E', '\u001B'], ['f', '\f'], ['n', '\n'], ['r', '\r'], ['t', '\t'], ['v', '\v']);

/**
 * A numeric escape of ANSI-C quoting: the pattern of its digits and their radix.
 */
interface NumericEscape {
  readonly pattern: RegExp;
  readonly radix: number;
}

/**
 * The numeric escapes: octal (`\101`), hexadecimal (`\x41`) and Unicode (`A`, `\U00000041`).
 */
const NUMERIC_ESCAPES: readonly NumericEscape[] = [
  {
    pattern: /^\\([0-7]{1,3})$/u,
    radix: 8,
  },
  {
    pattern: /^\\x([\dA-Fa-f]{1,2})$/u,
    radix: 16,
  },
  {
    pattern: /^\\u([\dA-Fa-f]{1,4})$/u,
    radix: 16,
  },
  {
    pattern: /^\\U([\dA-Fa-f]{1,8})$/u,
    radix: 16,
  },
];

/**
 * A control-character escape: `\c` and the character whose code it clears all but the low five bits of.
 */
const CONTROL_ESCAPE = /^\\c([\s\S])$/u;

/**
 * An escape of ANSI-C quoting, captured so that splitting a text on it keeps it: a numeric one, a control character
 * (`\cX`) or a single character.
 */
const ESCAPE = /(\\(?:[0-7]{1,3}|x[\dA-Fa-f]{1,2}|u[\dA-Fa-f]{1,4}|U[\dA-Fa-f]{1,8}|c[\s\S]|[\s\S]))/u;

/**
 * The highest code point Unicode has.
 */
const MAX_CODE_POINT = 0x10_ff_ff;

/**
 * The low five bits of a character code, which a control character keeps.
 */
const CONTROL_BITS = 0x1f;

/**
 * The character a numeric escape stands for.
 */
const numericEscape = (escape: string) => {
  return Array.findFirst(NUMERIC_ESCAPES, ({ pattern, radix }) => {
    return pipe(
      escape,
      String.match(pattern),
      Option.flatMapNullishOr((match) => {
        return match[1];
      }),
      Option.map((digits) => {
        return globalThis.String.fromCodePoint(Number.min(globalThis.Number.parseInt(digits, radix), MAX_CODE_POINT));
      }),
    );
  });
};

/**
 * The control character `\cX` stands for: the character's code, upper case, with all but its low five bits cleared.
 */
const controlEscape = (escape: string) => {
  return pipe(
    escape,
    String.match(CONTROL_ESCAPE),
    Option.flatMapNullishOr((match) => {
      return match[1];
    }),
    Option.flatMap((character) => {
      return pipe(character, String.toUpperCase, String.codePointAt(0));
    }),
    Option.map((code) => {
      return globalThis.String.fromCodePoint(code & CONTROL_BITS);
    }),
  );
};

/**
 * The text one escape stands for; an unknown escape stays as it is, backslash included.
 */
const decodeEscape = (escape: string) => {
  return pipe(
    numericEscape(escape),
    Option.orElse(() => {
      return controlEscape(escape);
    }),
    Option.orElse(() => {
      return HashMap.get(CHARACTER_ESCAPES, pipe(escape, String.slice(1)));
    }),
    Option.getOrElse(Function.constant(escape)),
  );
};

/**
 * The text of an ANSI-C quoted string (`$'…'`) with its escapes decoded, as bash decodes them.
 */
export const decodeAnsiC = (text: string) => {
  const pieces = pipe(text, String.split(ESCAPE));

  return Array.join(
    Array.map(pieces, (piece, index) => {
      if (Number.remainder(index, 2) === 0) {
        return piece;
      }

      return decodeEscape(piece);
    }),
    '',
  );
};
