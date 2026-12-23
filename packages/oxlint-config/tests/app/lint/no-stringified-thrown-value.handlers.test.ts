import { describe } from '@effect/vitest';
import { Array, String } from 'effect';

import { noStringifiedThrownValue } from '#src/app/lint/no-stringified-thrown-value.ts';
import { ruleTester } from '#src/shared/lib/rule-tester.ts';

/**
 * The imports of the functions `effect` itself does not export.
 */
const IMPORTS = "import { Argument, Flag, Param } from 'effect/cli'; import { AsyncResult } from 'effect/reactivity'; import { NodeSink, NodeStream } from '@effect/platform-node';";

/**
 * The calls that take the handler of a thrown value as an argument, each with `HANDLER` where it stands.
 */
const POSITIONAL = [
  'Effect.effectify(readFile, onError, HANDLER)',
  'Channel.catchDefect(HANDLER)',
  'Channel.catchDefect(channel, HANDLER)',
  'Effect.trackDefects(failures, HANDLER)',
  'Effect.trackDefects(program, failures, HANDLER)',
  'Stream.fromAsyncIterable(rows, HANDLER)',
  'Channel.fromAsyncIterable(rows, HANDLER)',
  'Channel.fromAsyncIterableArray(rows, HANDLER)',
  'Flag.mapTryCatch(parse, HANDLER)',
  'Flag.mapTryCatch(flag, parse, HANDLER)',
  'Argument.mapTryCatch(parse, HANDLER)',
  'Param.mapTryCatch(parse, HANDLER)',
];

/**
 * The calls that take the handler of a thrown value as an option, each with `HANDLER` where it stands.
 */
const OPTIONS = [
  'Stream.fromReadableStream({ evaluate, onError: HANDLER })',
  'Channel.fromReadableStream({ evaluate, onError: HANDLER })',
  'Channel.fromWritableStream({ evaluate, onError: HANDLER })',
  'Channel.fromTransformStream({ evaluate, onError: HANDLER })',
  'Sink.fromWritableStream({ evaluate, onError: HANDLER })',
  'AsyncResult.matchWithError(result, { onDefect: HANDLER, onError, onInitial, onSuccess })',
  'AsyncResult.matchWithWaiting({ onDefect: HANDLER, onError, onSuccess, onWaiting })',
  'NodeStream.fromReadable({ evaluate, onError: HANDLER })',
  'NodeStream.fromReadableChannel({ evaluate, onError: HANDLER })',
  'NodeStream.fromDuplex({ evaluate, onError: HANDLER })',
  'NodeStream.pipeThroughDuplex(bytes, { evaluate, onError: HANDLER })',
  'NodeStream.toString(readable, { onError: HANDLER })',
  'NodeStream.toArrayBuffer(readable, { onError: HANDLER })',
  'NodeStream.toUint8Array(readable, { onError: HANDLER })',
  'NodeSink.fromWritable({ evaluate, onError: HANDLER })',
  'NodeSink.fromWritableChannel({ evaluate, onError: HANDLER })',
  'NodeSink.pullIntoWritable({ onError: HANDLER, pull, writable })',
];

/**
 * A module that makes one of the calls with a handler in its place.
 */
const moduleOf = (call: string, handler: string): string => {
  return `${IMPORTS} const made = ${String.replace(call, 'HANDLER', handler)};`;
};

describe('house/no-stringified-thrown-value', () => {
  ruleTester.run('house/no-stringified-thrown-value', noStringifiedThrownValue, {
    invalid: Array.cartesianWith([...POSITIONAL, ...OPTIONS], ['(thrown) => describe(String(thrown))', 'String'], (call, handler) => {
      return {
        code: moduleOf(call, handler),
        errors: [
          {
            messageId: 'stringifiedThrownValue',
          },
        ],
      };
    }),
    valid: [
      {
        code: moduleOf('Flag.mapTryCatch(HANDLER, describeFailure)', '(text) => parse(String(text))'),
        name: 'the function whose throw is caught',
      },
      {
        code: moduleOf('Effect.effectify(readFile, HANDLER)', '(error) => describe(String(error))'),
        name: 'the typed error of a callback, the last argument where the call names no handler of a throw',
      },
      {
        code: moduleOf('AsyncResult.matchWithError(result, { onDefect, onError: HANDLER, onInitial, onSuccess })', '(error) => String(error)'),
        name: 'the typed failure of a call that has an option for the thrown value',
      },
      {
        code: moduleOf('AsyncResult.matchWithError(result, { onDefect: HANDLER, onError, onInitial, onSuccess })', '(defect, failure) => describe(String(failure))'),
        name: 'the typed result a handler gets beside the thrown value',
      },
      {
        code: moduleOf('Effect.effectify(readFile, onError, HANDLER)', 'function (thrown, passed) { return describe(String(passed)); }'),
        name: 'the arguments a handler gets beside the thrown value',
      },
      {
        code: moduleOf('Stream.fromReadableStream({ evaluate: HANDLER, onError })', '(text) => open(String(text))'),
        name: 'another option',
      },
      {
        code: moduleOf('Effect.tryPromise({ onError: HANDLER, try: load })', '(error) => String(error)'),
        name: 'a key the call does not read',
      },
      {
        code: 'const read = reader.run({ onError: (error) => String(error) });',
        name: 'a function of the file',
      },
    ],
  });
});
