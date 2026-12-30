import { describe, it } from '@effect/vitest';
import { assertFailure, assertSuccess } from '@effect/vitest/utils';
import { mistypedAt } from '@microeinhundert/test-kit';
import { Effect, Result, Schema, SchemaAST } from 'effect';

import { deskOptional } from '#src/shared/api/desk-optional.ts';
import { WireRelease } from '#src/shared/api/release-wire.ts';
import { WireShow } from '#src/shared/api/show-wire.ts';
import { WireTransport } from '#src/shared/api/transport-wire.ts';
import { WireTrusses } from '#src/shared/api/trusses-wire.ts';
import { ActIndex, Rate, TransportSeconds } from '#src/shared/model/show-measures.ts';
import { RailIndex, TrussHeight, TrussTiltDegrees } from '#src/shared/model/trusses-command.ts';
import { sessionQuotes } from '#tests/helpers/session-quotes.ts';

/**
 * Reads the `Command` a call's answer echoes with the wire schema of its function.
 */
const echoOf = <Value, Encoded>(wire: Schema.Codec<Value, Encoded>) => {
  const decode = Schema.decodeUnknownResult(
    Schema.Struct({
      Command: wire,
    }),
  );

  return (answer: Schema.Json) => {
    return Result.map(decode(answer), (echo) => {
      return echo.Command;
    });
  };
};

/**
 * Reads the echo of `SetTransport`.
 */
const transportEcho = echoOf(WireTransport);

/**
 * Reads the echo of `SetTrusses`.
 */
const trussesEcho = echoOf(WireTrusses);

/**
 * Reads the echo of `Release`.
 */
const releaseEcho = echoOf(WireRelease);

/**
 * Reads the echo of `SetShow`.
 */
const showEcho = echoOf(WireShow);

describe('The wire of a command’s echo', () => {
  it.effect('reads the echoes the stage answered in the documented session, an optional echoed empty as one left out', () => {
    return Effect.gen(function* () {
      const session = yield* sessionQuotes;

      assertSuccess(transportEcho(session.setTransport), {
        isPlaying: false,
        rate: Rate.make(1),
        seconds: TransportSeconds.make(16.25),
      });
      assertSuccess(trussesEcho(session.setTrussesAnswer), {
        flown: [],
        rails: [
          {
            index: RailIndex.make(3),
            parameters: {
              height: TrussHeight.make(12),
              tilt: TrussTiltDegrees.make(10),
            },
          },
        ],
      });
      assertSuccess(releaseEcho(session.releaseAllAnswer), {
        channels: [],
      });
    });
  });

  it('refuses an optional written as a bare value, which the stage ignores', () => {
    const bare = showEcho({
      Command: {
        Clock: {
          Act: 4,
        },
      },
    });

    assertFailure(
      Result.mapError(bare, (error) => {
        return error.message;
      }),
      mistypedAt(['Command', 'Clock', 'Act'], SchemaAST.toEncoded(deskOptional('Act', ActIndex).ast)),
    );
  });
});
