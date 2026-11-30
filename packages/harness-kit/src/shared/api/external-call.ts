import { type ProcessRun, runProcess } from '@studio/effect-kit';
import { Duration, Effect, Match, Stream, String } from 'effect';
import { ChildProcess } from 'effect/process';

import { ExternalNotFound, ExternalProtocolViolated, ExternalRefused, ExternalSetupFailed, ExternalTimedOut, ExternalUnsupported } from '#src/shared/model/protocol-failures.ts';
import { decodeRefusalResponse, type ExternalExecutable, type Operation, PROTOCOL_VERSION, type RefusalResponse } from '#src/shared/model/protocol-message.ts';

/**
 * How long a stopped executable may take to end before it is killed; a call that runs out of time ends within its timeout
 * and this grace.
 */
export const SHUTDOWN_GRACE = Duration.seconds(1);

/**
 * The executable and operation of one call, as its failures name them, with the given message.
 */
interface CallFailure {
  readonly executable: string;
  readonly message: string;
  readonly operation: string;
}

/**
 * The fields of a failure of the given call, with the given problem after the executable and the operation.
 */
const failureFields = (external: ExternalExecutable, operation: string, problem: string): CallFailure => {
  return {
    executable: external.executable,
    message: `${external.executable} ${operation}: ${problem}`,
    operation,
  };
};

/**
 * The failure of a refusal of the given kind and message: `not_found` and `unsupported` have their own failures.
 */
const refusal = (external: ExternalExecutable, operation: string, error: RefusalResponse['error']) => {
  return Match.value(error.kind).pipe(
    Match.when('not_found', () => {
      return ExternalNotFound.make(failureFields(external, operation, `not found: ${error.message}`));
    }),
    Match.when('unsupported', () => {
      return ExternalUnsupported.make(failureFields(external, operation, `unsupported: ${error.message}`));
    }),
    Match.orElse((kind) => {
      return ExternalRefused.make({
        ...failureFields(external, operation, `refused (${kind}): ${error.message}`),
        kind,
      });
    }),
  );
};

/**
 * The failure of an executable that broke the protocol, with the given problem.
 */
const violated = (external: ExternalExecutable, operation: string, problem: string) => {
  return ExternalProtocolViolated.make(failureFields(external, operation, `protocol violated: ${problem}`));
};

/**
 * The failure of a run that exited with 1: the remote's refusal its standard output carries.
 */
const refused = Effect.fnUntraced(function* (external: ExternalExecutable, operation: string, stdout: string) {
  const response = yield* Effect.mapError(decodeRefusalResponse(stdout), (error) => {
    return violated(external, operation, `it exited with 1 without an error of version ${PROTOCOL_VERSION}: ${error.message}`);
  });

  return yield* refusal(external, operation, response.error);
});

/**
 * The output of a run that ended with the given exit code, or its failure: 0 answers, 1 is a remote refusal, 2 a local
 * setup failure, and any other code breaks the protocol.
 */
const answer = <Input, InputEncoded, Output, OutputEncoded>(external: ExternalExecutable, operation: Operation<Input, InputEncoded, Output, OutputEncoded>, run: ProcessRun) => {
  const exitCode: number = run.exitCode;

  return Match.value(exitCode).pipe(
    Match.when(0, () => {
      return Effect.mapBoth(operation.decodeResponse(run.stdout), {
        onFailure: (error) => {
          return violated(external, operation.name, `its output is not a response of version ${PROTOCOL_VERSION}: ${error.message}`);
        },
        onSuccess: (response) => {
          return response.output;
        },
      });
    }),
    Match.when(1, () => {
      return refused(external, operation.name, run.stdout);
    }),
    Match.when(2, () => {
      return Effect.fail(ExternalSetupFailed.make(failureFields(external, operation.name, `setup failed: ${String.trim(run.stderr)}`)));
    }),
    Match.orElse((code) => {
      return Effect.fail(violated(external, operation.name, `it exited with ${code}, not 0, 1 or 2`));
    }),
  );
};

/**
 * Runs the executable on the operation alone, with the request on its standard input, under its timeout: a process that
 * cannot be started is a setup failure, one a signal ends breaks the protocol, and one still running at the timeout is
 * stopped.
 */
const runOperation = (external: ExternalExecutable, operation: string, request: string) => {
  return runProcess(
    ChildProcess.make(external.executable, [operation], {
      forceKillAfter: SHUTDOWN_GRACE,
      stdin: Stream.encodeText(Stream.make(request)),
    }),
  ).pipe(
    Effect.catchTags({
      PlatformError: (error) => {
        return Effect.fail(
          ExternalSetupFailed.make({
            ...failureFields(external, operation, `it could not be run: ${error.message}`),
            cause: error,
          }),
        );
      },
      ProcessSignalled: (error) => {
        return Effect.fail(violated(external, operation, `it was ended by ${error.signal}`));
      },
    }),
    Effect.timeoutOrElse({
      duration: external.timeout,
      orElse: () => {
        return Effect.fail(ExternalTimedOut.make(failureFields(external, operation, `no answer within ${Duration.format(external.timeout)}`)));
      },
    }),
  );
};

/**
 * Calls an external Policy or adapter: runs its executable with the operation's name as its one argument, so no secret
 * ever goes on its command line, writes the request `{"protocol": 1, "input": …}` to its standard input and reads its
 * answer by its exit code. Exit 0 gives the `output` of its response; exit 1 fails with the remote's refusal
 * (`ExternalNotFound`, `ExternalUnsupported` or `ExternalRefused`), exit 2 with `ExternalSetupFailed`, and anything
 * else with `ExternalProtocolViolated`. A call that runs longer than the executable's timeout is stopped and fails with
 * `ExternalTimedOut`. An input the operation's schema refuses is a defect.
 */
export const callExternal = Effect.fn('callExternal')(function* <Input, InputEncoded, Output, OutputEncoded>(external: ExternalExecutable, operation: Operation<Input, InputEncoded, Output, OutputEncoded>, input: Input) {
  // An input its type allows but a check of the operation's schema refuses is the caller's bug, not the executable's.
  const request = yield* Effect.orDie(
    operation.encodeRequest({
      input,
      protocol: PROTOCOL_VERSION,
    }),
  );

  const run = yield* runOperation(external, operation.name, request);

  return yield* answer(external, operation, run);
});
