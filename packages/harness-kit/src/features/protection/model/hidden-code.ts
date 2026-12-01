import { allPipelines, type ArithmeticPart, type Command, type DoubleQuotedPart, type Parameter, programName, type Script, type SimpleCommand, type Word, type WordPart } from '@studio/shell-syntax';
import { Array, Function, Match, Option, pipe, Record, String, Struct } from 'effect';

import { type Evaluated, evaluatedArguments, evaluatedParts, identifiers, literalText, merged, NOTHING } from '#src/features/protection/model/evaluated-text.ts';
import { assignedValues, lineAssignments, type Variables } from '#src/features/protection/model/line-variables.ts';

/**
 * A command substitution in an array subscript, `[` then `$(` or a backtick, however deep the brackets nest: bash runs
 * it when it evaluates the text as arithmetic or as a subscripted name, even when the text came from single quotes or a
 * variable's value, which no parser expands.
 */
const SUBSCRIPTED_CODE = /\[[\s\S]*?(?:\$\(|`)/u;

/**
 * A command substitution anywhere in a text: bash runs it when it expands the text as a prompt (`${x@P}`) or as code
 * (`eval`).
 */
const CODE = /\$\(|`/u;

/**
 * The words that run the next word as a builtin: `builtin let`, `command declare`.
 */
const BUILTIN_WRAPPERS = ['builtin', 'command'];

/**
 * How a parameter expansion's operator starts when it evaluates arithmetic: a subscript (`${a[i]}`) or an offset
 * (`${x:i}`, but not `${x:-…}`, `${x:=…}`, `${x:+…}` or `${x:?…}`).
 */
const EVALUATING_OPERATOR = /^(?:\[|:[^-=+?])/u;

/**
 * The prompt-string transformation, `${x@P}`, which runs the substitutions in the value of `x`.
 */
const PROMPT_OPERATOR = '@P';

/**
 * The name the parser gives an indirection, `${!x}`, which reads the variable the value of `x` names, subscript
 * included.
 */
const INDIRECTION = '!';

/**
 * What a parameter expansion evaluates itself: its subscript or offset as arithmetic, the value of the variable its
 * indirection names, or the value its prompt transformation expands as code.
 */
const parameterEvaluated = (parameter: Parameter): Evaluated => {
  const operator = literalText(parameter.parts);

  if (parameter.name === INDIRECTION) {
    return {
      ...NOTHING,
      names: identifiers(operator),
    };
  }

  if (pipe(operator, String.endsWith(PROMPT_OPERATOR))) {
    return {
      ...NOTHING,
      codeNames: [parameter.name],
    };
  }

  if (!EVALUATING_OPERATOR.test(operator)) {
    return NOTHING;
  }

  return evaluatedParts(parameter.parts);
};

/**
 * What the expansions among some parts evaluate: arithmetic expansions, and parameter expansions with an evaluating
 * operator, inside double quotes and nested in one another too.
 */
const partsEvaluated = (parts: readonly (ArithmeticPart | DoubleQuotedPart | WordPart)[]): Evaluated => {
  return merged(
    Array.map(parts, (part) => {
      return Match.value(part).pipe(
        Match.tag('DoubleQuoted', ({ parts: inner }) => {
          return partsEvaluated(inner);
        }),
        Match.tag('Arithmetic', ({ parts: inner }) => {
          return merged([evaluatedParts(inner), partsEvaluated(inner)]);
        }),
        Match.tag('Parameter', (parameter) => {
          return merged([parameterEvaluated(parameter), partsEvaluated(parameter.parts)]);
        }),
        Match.tag('AnsiCQuoted', 'CommandSubstitution', 'Escaped', 'Literal', 'ProcessSubstitution', 'SingleQuoted', Function.constant(NOTHING)),
        Match.exhaustive,
      );
    }),
  );
};

/**
 * What the expansions of a word evaluate.
 */
const wordEvaluated = ({ parts }: Word) => {
  return partsEvaluated(parts);
};

/**
 * What a simple command evaluates: the expansions in its words and assignment values, and the arguments its program
 * evaluates (`evaluatedArguments`), behind `builtin` or `command` too.
 */
const simpleEvaluated = ({ assignments, words }: SimpleCommand) => {
  const run = Array.dropWhile(words, ({ parts }) => {
    return Array.contains(BUILTIN_WRAPPERS, literalText(parts));
  });

  const program = Option.match(Array.head(run), {
    onNone: () => {
      return NOTHING;
    },
    onSome: ({ parts }) => {
      return evaluatedArguments(programName(literalText(parts)), Array.drop(run, 1));
    },
  });

  return merged([program, ...Array.map([...Array.map(assignments, Struct.get('value')), ...words], wordEvaluated)]);
};

/**
 * What the expansions of some words evaluate.
 */
const wordsEvaluated = (words: readonly Word[]) => {
  return merged(Array.map(words, wordEvaluated));
};

/**
 * What a command evaluates itself, outside the scripts it nests: a simple command's, the arithmetic of an arithmetic
 * command or a C-style `for` header, and the expansions of the words a `for … in` list, a `case` subject and its
 * patterns expand, as in a simple command's words.
 */
const commandEvaluated = (command: Command): Evaluated => {
  return Match.value(command).pipe(
    Match.tag('SimpleCommand', simpleEvaluated),
    Match.tag('ArithmeticCommand', ({ expression }) => {
      return wordEvaluated(expression);
    }),
    Match.tag('ArithmeticFor', ({ header }) => {
      return wordEvaluated(header);
    }),
    Match.tag('For', ({ items }) => {
      return wordsEvaluated(Option.getOrElse(items, Array.empty<Word>));
    }),
    Match.tag('Case', ({ arms, subject }) => {
      return wordsEvaluated([subject, ...Array.flatMap(arms, Struct.get('patterns'))]);
    }),
    Match.tag('FunctionDefinition', 'Group', 'If', 'Loop', 'Subshell', Function.constant(NOTHING)),
    Match.exhaustive,
  );
};

/**
 * The variables of `variables` that evaluating the given names reaches: the names, and those their values name in turn.
 */
const reachedNames = (names: readonly string[], variables: Variables, seen: readonly string[]): readonly string[] => {
  const fresh = Array.filter(Array.dedupe(names), (name) => {
    return Record.has(variables, name) && !Array.contains(seen, name);
  });

  if (Array.isReadonlyArrayEmpty(fresh)) {
    return seen;
  }

  const next = Array.flatMap(fresh, (name) => {
    return identifiers(variables[name] ?? '');
  });

  return reachedNames(next, variables, [...seen, ...fresh]);
};

/**
 * The values the line assigns the variables that evaluating the given names reaches.
 */
const reachedValues = (names: readonly string[], variables: Variables) => {
  return Array.getSomes(
    Array.map(reachedNames(names, variables, []), (name) => {
      return Record.get(variables, name);
    }),
  );
};

/**
 * The text of the first command a line hides from every parser in text bash evaluates: in the subscript of text it
 * evaluates as arithmetic or a subscripted name (`let 'a[$(id)]'`, `x='a[$(id)]'; (( x ))`, `${arr[x]}`, `${y:x}`,
 * `${!x}`, `declare`, `printf -v`, `unset`, `read`, the `-v` test) or anywhere in text it evaluates as code (`${x@P}`,
 * `eval`), directly or through the values of the variables the line assigns and that text names. None for a line that
 * evaluates no such text.
 */
export const hiddenCode = (script: Script) => {
  const evaluated = merged(Array.map(Array.flatMap(allPipelines(script), Struct.get('commands')), commandEvaluated));
  const variables = assignedValues(lineAssignments(script));

  const subscripted = Array.filter([...evaluated.texts, ...reachedValues(evaluated.names, variables)], (text) => {
    return SUBSCRIPTED_CODE.test(text);
  });

  const code = Array.filter([...evaluated.code, ...reachedValues(evaluated.codeNames, variables)], (text) => {
    return CODE.test(text);
  });

  return Array.head([...subscripted, ...code]);
};
