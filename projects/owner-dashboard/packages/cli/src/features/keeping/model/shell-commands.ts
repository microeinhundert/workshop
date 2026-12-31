import { Array, Function, Match, Option, pipe, String } from 'effect';

/**
 * A command that has begun, and the quotes or the comment that the next sign stands in.
 */
interface OpenCommand {
  readonly quote: "'" | '"' | '#' | '';
  readonly text: string;
}

/**
 * How far a text is read.
 */
interface Reading {
  readonly commands: readonly string[];
  readonly current: OpenCommand;
  readonly isEscaped: boolean;
  /**
   * The commands that the current one stands in, the nearest first.
   */
  readonly outer: readonly OpenCommand[];
}

/**
 * A command before its first sign.
 */
const BEGINNING: OpenCommand = {
  quote: '',
  text: '',
};

/**
 * Text that a command reads as its input. It may hold commands that nobody runs, and quotes that nothing closes.
 */
const HERE_DOCUMENT = /(?<!<)<<-?[ \t]*(?<quote>["']?)(?<end>\w+)\k<quote>(?<rest>[^\n]*)(?:\n.*?)??\n[ \t]*\k<end>(?=[\s)]|$)/gsu;

/**
 * Adds a sign to the current command.
 */
const withSign = (reading: Reading, sign: string, quote: OpenCommand['quote']): Reading => {
  return {
    ...reading,
    current: {
      quote,
      text: String.concat(reading.current.text, sign),
    },
    isEscaped: false,
  };
};

/**
 * Ends the current command, and begins the next beside it.
 */
const ended = (reading: Reading): Reading => {
  return {
    ...reading,
    commands: Array.append(reading.commands, reading.current.text),
    current: BEGINNING,
  };
};

/**
 * Ends the current command at a bracket, and goes on with the one it stands in.
 */
const closed = (reading: Reading): Reading => {
  return Option.match(Array.head(reading.outer), {
    onNone: () => {
      return withSign(reading, ')', '');
    },
    onSome: (current) => {
      return {
        ...ended(reading),
        current,
        outer: Array.drop(reading.outer, 1),
      };
    },
  });
};

/**
 * Reads a sign that no quotes hold.
 */
const readBare = (reading: Reading, sign: string): Reading => {
  return Match.value(sign).pipe(
    Match.whenOr('"', "'", (quote) => {
      return withSign(reading, quote, quote);
    }),
    Match.whenOr('\n', ';', '&', '|', () => {
      return ended(reading);
    }),
    Match.when(')', () => {
      return closed(reading);
    }),
    Match.when('#', () => {
      return withSign(reading, '#', /(?:^|\s)$/u.test(reading.current.text) ? '#' : '');
    }),
    Match.orElse(() => {
      return withSign(reading, sign, '');
    }),
  );
};

/**
 * Reads a sign that stands in quotes or in a comment.
 */
const readHeld = (reading: Reading, sign: string): Reading => {
  const { quote } = reading.current;

  if (quote === '#' && sign === '\n') {
    return ended(reading);
  }

  return withSign(reading, sign, sign === quote ? '' : quote);
};

/**
 * Whether a bracket begins a command here: anywhere outside quotes, and as `$(` in double ones.
 */
const canBegin = ({ quote, text }: OpenCommand) => {
  return Match.value(quote).pipe(
    Match.when('', Function.constTrue),
    Match.when('"', () => {
      return String.endsWith(text, '$');
    }),
    Match.whenOr('#', "'", Function.constFalse),
    Match.exhaustive,
  );
};

/**
 * Reads the next sign.
 */
const readSign = (reading: Reading, sign: string): Reading => {
  const { current, isEscaped, outer } = reading;

  if (isEscaped) {
    return withSign(reading, sign, current.quote);
  }

  if (sign === '\\' && current.quote !== "'") {
    return {
      ...withSign(reading, sign, current.quote),
      isEscaped: true,
    };
  }

  if (sign === '(' && canBegin(current)) {
    return {
      ...reading,
      current: BEGINNING,
      outer: Array.prepend(outer, current),
    };
  }

  if (String.isEmpty(current.quote)) {
    return readBare(reading, sign);
  }

  return readHeld(reading, sign);
};

/**
 * The commands that a text of the shell runs, those inside others too. Quotes, comments
 * and here-documents are kept apart, so that a sign in a title ends no command.
 */
export const shellCommands = (text: string): readonly string[] => {
  const signs = pipe(text, String.replaceAll(HERE_DOCUMENT, '$<rest>\n'), String.replaceAll('\\\n', ' '), Array.fromIterable);

  const { commands, current, outer } = Array.reduce(
    signs,
    {
      commands: [],
      current: BEGINNING,
      isEscaped: false,
      outer: [],
    },
    readSign,
  );

  const unended = Array.map([current, ...outer], (command) => {
    return command.text;
  });

  return Array.map([...commands, ...unended], String.trim);
};
