import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { guideText } from '@microeinhundert/docs/testing';
import { STAGE_FUNCTIONS } from '@microeinhundert/perihelion-remote-control/stage-reference';
import { Array, Effect, FileSystem, Option, pipe, Schema, String } from 'effect';

import { callProblem } from '#tests/helpers/call-problems.ts';
import { callsIn, compacted, type ExampleCall, jsonExamples, StageCall } from '#tests/helpers/examples.ts';

/**
 * The text of the document that records what a running stage was sent and answered, without its white space.
 */
const recordedSession = Effect.gen(function* () {
  const fileSystem = yield* FileSystem.FileSystem;
  const text = yield* fileSystem.readFileString('../../docs/remote-control.md');

  return compacted(text);
});

/**
 * Writes the parameters of a call as JSON.
 */
const encodeParameters = Schema.encodeEffect(Schema.fromJsonString(StageCall.fields.parameters));

/**
 * What is wrong with the channels a picture of a head is captioned with, sent to one head.
 */
const captionProblem = Effect.fnUntraced(function* (fields: string) {
  const parameters = yield* Schema.decodeEffect(Schema.fromJsonString(Schema.Json))(`{${fields}}`);

  return callProblem({
    call: {
      functionName: 'SetFixtures',
      parameters: {
        Command: {
          Fixtures: [
            {
              Id: {
                Id: 0,
              },
              Parameters: parameters,
            },
          ],
        },
      },
    },
    file: fields,
  });
});

/**
 * Calls the stage refuses: a value out of its range, a bare value where the field repeats its name, a field there is
 * not, a command where none is taken, and a function there is not.
 */
const REFUSED: readonly ExampleCall['call'][] = [
  {
    functionName: 'SetView',
    parameters: {
      Command: {
        View: 'Crane',
        Zoom: 0.5,
      },
    },
  },
  {
    functionName: 'SetFixtures',
    parameters: {
      Command: {
        Fixtures: [
          {
            Id: {
              Id: 27,
            },
            Parameters: {
              Dimmer: 1,
            },
          },
        ],
      },
    },
  },
  {
    functionName: 'SetTransport',
    parameters: {
      Command: {
        Speed: 2,
      },
    },
  },
  {
    functionName: 'GetState',
    parameters: {
      Command: {},
    },
  },
  {
    functionName: 'SetCrowd',
    parameters: {
      Command: {},
    },
  },
];

layer(NodeServices.layer)('The examples the pages show', (it) => {
  it.effect('call only functions the stage has, each with a command its client’s schemas take whole', () => {
    return Effect.gen(function* () {
      const examples = yield* jsonExamples('');

      const calls = Array.flatMap(examples, ({ file, json }) => {
        return Array.map(callsIn(json), (call): ExampleCall => {
          return {
            call,
            file,
          };
        });
      });

      assert.isAbove(calls.length, 20);
      assert.deepStrictEqual(Array.getSomes(Array.map(calls, callProblem)), []);
    });
  });

  it.effect('show the answers a running stage gave, digit for digit', () => {
    return Effect.gen(function* () {
      const session = yield* recordedSession;
      const answers = yield* jsonExamples('answers');

      const unrecorded = Array.filter(answers, ({ text }) => {
        return !pipe(session, String.includes(compacted(text)));
      });

      assert.isAbove(answers.length, 10);
      assert.deepStrictEqual(unrecorded, []);
    });
  });

  it.effect('show, for every function, a request a running stage took', () => {
    return Effect.gen(function* () {
      const session = yield* recordedSession;
      const requests = yield* jsonExamples('requests');

      const calls = yield* Effect.forEach(
        Array.flatMap(requests, ({ json }) => {
          return callsIn(json);
        }),
        Effect.fnUntraced(function* ({ functionName, parameters }: ExampleCall['call']) {
          const written = yield* encodeParameters(parameters);

          return compacted(String.concat(functionName, written));
        }),
        {
          concurrency: 1,
        },
      );

      const unrecorded = Array.filter(calls, (call) => {
        return !pipe(session, String.includes(call));
      });

      assert.strictEqual(calls.length, STAGE_FUNCTIONS.length);
      assert.deepStrictEqual(unrecorded, []);
    });
  });

  it.effect('caption each picture of a head with channels the stage takes', () => {
    return Effect.gen(function* () {
      const text = yield* guideText('(guides)/lights/heads.mdx');

      const matches = pipe(text, String.matchAll(/ fields='(?<fields>[^']+)'/gu), Array.fromIterable);

      const captions = Array.map(matches, ({ groups }) => {
        return groups?.fields ?? '';
      });

      const problems = yield* Effect.forEach(captions, captionProblem, {
        concurrency: 1,
      });

      assert.strictEqual(captions.length, 8);
      assert.deepStrictEqual(Array.getSomes(problems), []);
    });
  });

  it('would fail the check of their calls on each kind of request the stage refuses', () => {
    const problems = Array.map(REFUSED, (call) => {
      return callProblem({
        call,
        file: 'refused.json',
      });
    });

    assert.isTrue(Array.every(problems, Option.isSome));
  });
});
