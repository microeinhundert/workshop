import { assert, describe, it } from '@effect/vitest';
import { Duration, Function, Option, Result, Struct } from 'effect';

import { type GateCall, requireGateRequest, requireSeconds } from '#src/features/gate/model/gate-request.ts';
import { GateNameSchema } from '#src/features/gate/model/gate.ts';

/**
 * A call of `gate run test -- npm test`, with the given changes.
 */
const callWith = (changes: Partial<GateCall>): GateCall => {
  return {
    command: ['npm', 'test'],
    exclusive: false,
    name: 'test',
    timeout: Option.none(),
    ...changes,
  };
};

/**
 * The message of a refused call.
 */
const refusal = (call: GateCall) => {
  return Result.match(requireGateRequest(call, '/repo'), {
    onFailure: (failure) => {
      return failure.message;
    },
    onSuccess: Function.constant('accepted'),
  });
};

describe('Gate request', () => {
  it('a call without --timeout runs for at most an hour in the given folder', () => {
    const request = requireGateRequest(callWith({}), '/repo');

    assert.deepStrictEqual(
      request,
      Result.succeed({
        command: ['npm', 'test'],
        cwd: '/repo',
        exclusive: false,
        name: GateNameSchema.make('test'),
        timeout: Duration.hours(1),
      }),
    );
  });

  it('a name with a space is refused', () => {
    assert.include(
      refusal(
        callWith({
          name: 'my test',
        }),
      ),
      'may hold only letters',
    );
  });

  it.each([
    {
      text: 'soon',
    },
    {
      text: '08',
    },
    {
      text: '0',
    },
  ])('a --timeout of "$text" is refused', ({ text }) => {
    assert.include(
      refusal(
        callWith({
          timeout: Option.some(text),
        }),
      ),
      '--timeout takes a whole number of seconds',
    );
  });

  it('a call without a command is refused', () => {
    assert.include(
      refusal(
        callWith({
          command: [],
        }),
      ),
      'give the command to run',
    );
  });

  it('--for takes whole seconds', () => {
    assert.deepStrictEqual(requireSeconds('--for', '540'), Result.succeed(Duration.seconds(540)));
    assert.deepStrictEqual(Result.mapError(requireSeconds('--for', '1.5'), Struct.get('message')), Result.fail('harness-kit gate: --for takes a whole number of seconds above 0 without a leading zero, not "1.5".'));
  });
});
