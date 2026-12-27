import { requireStageFields, STAGE_FUNCTIONS, type StageFieldFailure, type StageStruct } from '@microeinhundert/perihelion-remote-control/stage-reference';
import { Array, Function, Option, Record, Result, Schema, Tuple } from 'effect';

import { type ExampleCall, isJsonObject } from '#tests/helpers/examples.ts';

/**
 * The fields of a struct, read once for all the calls that send it: reading them walks its whole schema, which takes
 * most of the time of a check that reads them for each call.
 */
const fieldsOf = Function.memoize(requireStageFields);

/**
 * A command with the fields it leaves out at the values the stage takes for them, as the reference lists them. The
 * client writes such a field always, so its schema asks for one a hand-written request may leave out.
 */
const requireFilled = (struct: StageStruct, command: Schema.Json): Result.Result<Schema.Json, StageFieldFailure> => {
  if (!isJsonObject(command)) {
    return Result.succeed(command);
  }

  return Result.map(fieldsOf(struct), (fields) => {
    const fallbacks = Array.map(fields, ({ fallback, wireName }) => {
      return Option.map(fallback, (value) => {
        return Tuple.make(wireName, value);
      });
    });

    return Record.fromEntries([...Array.getSomes(fallbacks), ...Record.toEntries(command)]);
  });
};

/**
 * What the schema of a command refuses in one, a field it does not know included; none for a command it takes whole.
 */
const commandProblem = (struct: StageStruct, command: Schema.Json): Option.Option<string> => {
  const read = Result.flatMap(
    requireFilled(struct, command),
    Schema.decodeUnknownResult(struct.wire, {
      onExcessProperty: 'error',
    }),
  );

  return Option.map(Result.getFailure(read), ({ message }) => {
    return message;
  });
};

/**
 * What is wrong with a call: a function the stage actor does not have, a command where the function takes none, or one
 * its schema refuses. None for a call the stage takes.
 */
export const callProblem = ({ call, file }: ExampleCall): Option.Option<string> => {
  const stageFunction = Array.findFirst(STAGE_FUNCTIONS, ({ name }) => {
    return name === call.functionName;
  });

  const problem = Option.match(stageFunction, {
    onNone: () => {
      return Option.some('the stage has no such function');
    },
    onSome: ({ takes }) => {
      return Option.match(takes, {
        onNone: () => {
          return Option.map(Option.fromUndefinedOr(call.parameters.Command), Function.constant('it takes no command'));
        },
        onSome: (struct) => {
          return commandProblem(struct, call.parameters.Command ?? null);
        },
      });
    },
  });

  return Option.map(problem, (text) => {
    return `${file}, ${call.functionName}: ${text}`;
  });
};
