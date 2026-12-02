import { allPipelines, type ArithmeticPart, type Command, commandWords, type DoubleQuotedPart, type Parameter, programName, type Script, type SimpleCommand, type Word, type WordPart } from '@microeinhundert/harness-kit-shell-syntax';
import { Array, Function, Match, Option, pipe, Predicate, Record, String, Struct } from 'effect';

import { associativeNames } from '#src/features/protection/model/associative-arrays.ts';
import { arrayEvaluated, type Evaluated, evaluatedArguments, evaluatedParts, identifiers, literalText, merged, NOTHING } from '#src/features/protection/model/evaluated-text.ts';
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
      reads: identifiers(operator),
    };
  }

  if (pipe(operator, String.endsWith(PROMPT_OPERATOR))) {
    return {
      ...NOTHING,
      codeNames: [parameter.name],
      reads: [parameter.name],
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
        Match.tag('ArrayValue', ({ elements }) => {
          return merged(
            Array.map(elements, ({ parts: inner }) => {
              return partsEvaluated(inner);
            }),
          );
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
 * The program a simple command runs and its argument words, behind `builtin` or `command` too; none for a command of
 * assignments alone.
 */
const programRun = (command: SimpleCommand) => {
  const run = Array.dropWhile(command.words, ({ parts }) => {
    return Array.contains(BUILTIN_WRAPPERS, literalText(parts));
  });

  return Option.map(Array.head(run), ({ parts }) => {
    return {
      args: Array.drop(run, 1),
      program: programName(literalText(parts)),
    };
  });
};

/**
 * What a simple command's assignments evaluate: the subscript of an element assignment (`a[i]=x`) as arithmetic, and
 * the index of each `[index]=` element of an array value (`x=([i]=a)`), but nothing of an array the line declares
 * associative (`associative`), whose subscripts bash expands as text.
 */
const assignmentsEvaluated = (command: SimpleCommand, associative: readonly string[]) => {
  return merged(
    Array.map(command.assignments, ({ name, subscript, value }) => {
      if (Array.contains(associative, name)) {
        return NOTHING;
      }

      const element = Option.match(subscript, {
        onNone: Function.constant(NOTHING),
        onSome: ({ parts }) => {
          return evaluatedParts(parts);
        },
      });

      return merged([
        element,
        arrayEvaluated(value.parts, {
          associative: false,
          integer: false,
        }),
      ]);
    }),
  );
};

/**
 * What the program of a simple command evaluates among its arguments (`evaluatedArguments`), behind `builtin` or
 * `command` too, and what its assignments evaluate (`assignmentsEvaluated`); nothing for a compound command.
 */
const programEvaluated = (command: Command, associative: readonly string[]): Evaluated => {
  if (!Predicate.isTagged(command, 'SimpleCommand')) {
    return NOTHING;
  }

  const program = Option.match(programRun(command), {
    onNone: Function.constant(NOTHING),
    onSome: ({ args, program: name }) => {
      return evaluatedArguments(name, args);
    },
  });

  return merged([program, assignmentsEvaluated(command, associative)]);
};

/**
 * The arrays the commands of a line declare associative (`associativeNames`).
 */
const lineAssociativeNames = (commands: readonly Command[]) => {
  return Array.flatMap(commands, (command) => {
    if (!Predicate.isTagged(command, 'SimpleCommand')) {
      return [];
    }

    return Option.match(programRun(command), {
      onNone: Array.empty<string>,
      onSome: ({ args, program }) => {
        return associativeNames(program, args);
      },
    });
  });
};

/**
 * What a command evaluates itself, outside the scripts it nests: what its program and assignments evaluate, and
 * the expansions of every word it holds (`commandWords`): a simple command's words, assignment subscripts and values,
 * the arithmetic of an arithmetic command or a C-style `for` header, the words a `for … in` list, a `case` subject and
 * its patterns expand, and the targets and here-strings of its redirections, a heredoc opener's and an unquoted
 * heredoc's body included.
 */
const commandEvaluated = (command: Command, associative: readonly string[]): Evaluated => {
  return merged([programEvaluated(command, associative), ...Array.map(commandWords(command), wordEvaluated)]);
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
 * What a script evaluates, read once for both questions the guards ask of it (`hiddenCode`, `unknownEvaluations`): the
 * script, and each of its commands with what it evaluates (`commandEvaluated`).
 */
export interface ScriptEvaluation {
  readonly commands: readonly {
    readonly command: Command;
    readonly evaluated: Evaluated;
  }[];
  readonly script: Script;
}

/**
 * What a script and each of its commands evaluate.
 */
export const scriptEvaluation = (script: Script): ScriptEvaluation => {
  const commands = Array.flatMap(allPipelines(script), Struct.get('commands'));
  const associative = lineAssociativeNames(commands);

  return {
    commands: Array.map(commands, (command) => {
      return {
        command,
        evaluated: commandEvaluated(command, associative),
      };
    }),
    script,
  };
};

/**
 * The values the line assigns the variables that evaluating the given names reaches, as arithmetic or names (`names`)
 * and as code (`code`); the line's assignments are read only when it evaluates a variable at all.
 */
const reachedTexts = (evaluated: Evaluated, script: Script) => {
  if (Array.isReadonlyArrayEmpty(evaluated.names) && Array.isReadonlyArrayEmpty(evaluated.codeNames)) {
    return {
      code: [],
      names: [],
    };
  }

  const variables = assignedValues(lineAssignments(script));

  return {
    code: reachedValues(evaluated.codeNames, variables),
    names: reachedValues(evaluated.names, variables),
  };
};

/**
 * The text of the first command a line hides from every parser in text bash evaluates: in the subscript of text it
 * evaluates as arithmetic or a subscripted name (`let 'a[$(id)]'`, `x='a[$(id)]'; (( x ))`, `${arr[x]}`, `${y:x}`,
 * `${!x}`, `declare`, `printf -v`, `unset`, `read`, the `-v` test) or anywhere in text it evaluates as code (`${x@P}`,
 * `eval`), directly or through the values of the variables the line assigns and that text names. None for a line that
 * evaluates no such text.
 */
export const hiddenCode = ({ commands, script }: ScriptEvaluation) => {
  const evaluated = merged(Array.map(commands, Struct.get('evaluated')));
  const reached = reachedTexts(evaluated, script);

  const subscripted = Array.filter([...evaluated.texts, ...reached.names], (text) => {
    return SUBSCRIPTED_CODE.test(text);
  });

  const code = Array.filter([...evaluated.code, ...reached.code], (text) => {
    return CODE.test(text);
  });

  return Array.head([...subscripted, ...code]);
};

/**
 * The variables whose values bash evaluates (as arithmetic, a variable name, a prompt or code) where the line does not
 * give them (`known`, by name and the offset of the command that evaluates it), each named once with the command that
 * evaluates it: a guard cannot tell whether the value hides a command.
 */
export const unknownEvaluations = ({ commands }: ScriptEvaluation, known: (name: string, offset: number) => boolean) => {
  const unknown = Array.flatMap(commands, ({ command, evaluated }) => {
    return Array.filter(evaluated.reads, (name) => {
      return !known(name, command.span.start);
    });
  });

  return Array.dedupe(unknown);
};
