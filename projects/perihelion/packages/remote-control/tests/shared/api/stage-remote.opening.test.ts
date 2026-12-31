import { assert, describe, it } from '@effect/vitest';
import { assertFailure, deepStrictEqual } from '@effect/vitest/utils';
import { Array, Effect, pipe, Result, Schema, String } from 'effect';

import { AnnouncementId, ArtistName, LONGEST_ARTIST_NAME } from '#src/shared/model/show-start.ts';
import { answered, bodiesOf } from '#tests/helpers/scripted-remote-control.ts';
import { accepted, againstRemote } from '#tests/helpers/scripted-stage.ts';
import { readJson, sessionQuotes, stageCallOf } from '#tests/helpers/session-quotes.ts';

/**
 * The artist's name decoded from a text, failing with the message of its refusal.
 */
const requireName = (name: string) => {
  return Result.mapError(Schema.decodeResult(ArtistName)(name), ({ message }) => {
    return message;
  });
};

describe('Stage remote opening', () => {
  it.effect('starts the Show with its Opening and the artist’s name as it is written', () => {
    return Effect.gen(function* () {
      const { requests } = yield* againstRemote((stageRemote) => {
        return stageRemote.startShow({
          artist: ArtistName.make('Björk & 坂本龍一'),
          hasOpening: true,
        });
      }, accepted);

      const expected = yield* readJson('{"Command": {"bHasOpening": true, "Artist": {"Artist": "Björk & 坂本龍一"}}}');

      deepStrictEqual(bodiesOf(requests), [stageCallOf('StartShow', expected)]);
    });
  });

  it.effect('starts the Show without its Opening, an artist nobody knows as no field at all', () => {
    return Effect.gen(function* () {
      const { requests } = yield* againstRemote((stageRemote) => {
        return stageRemote.startShow({
          hasOpening: false,
        });
      }, accepted);

      const expected = yield* readJson('{"Command": {"bHasOpening": false}}');

      assert.deepStrictEqual(bodiesOf(requests), [stageCallOf('StartShow', expected)]);
    });
  });

  it.effect('skips the Opening with a command that carries nothing', () => {
    return Effect.gen(function* () {
      const { requests } = yield* againstRemote((stageRemote) => {
        return stageRemote.skipOpening;
      }, accepted);

      const expected = yield* readJson('{"Command": {}}');

      assert.deepStrictEqual(bodiesOf(requests), [stageCallOf('SkipOpening', expected)]);
    });
  });

  it.effect('reads from the state that the Opening plays and how long it still does', () => {
    return Effect.gen(function* () {
      const { openingState } = yield* sessionQuotes;

      const { result } = yield* againstRemote(
        (stageRemote) => {
          return stageRemote.state;
        },
        () => {
          return answered(200, openingState);
        },
      );

      assert.deepStrictEqual([result.phase, result.openingSecondsLeft, result.seconds], ['opening', 23.142313454300165, 0]);
    });
  });

  it.effect('reads from the state that the Show is over, held at its length', () => {
    return Effect.gen(function* () {
      const { endState } = yield* sessionQuotes;

      const { result } = yield* againstRemote(
        (stageRemote) => {
          return stageRemote.state;
        },
        () => {
          return answered(200, endState);
        },
      );

      assert.deepStrictEqual([result.phase, result.isPlaying, result.seconds, result.lengthSeconds], ['over', false, 150, 150]);
    });
  });

  it.effect('starts the Show with the announcement the Opening speaks, by its ID beside the name on the wall', () => {
    return Effect.gen(function* () {
      const announcement = AnnouncementId.make('0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef');

      const { requests } = yield* againstRemote((stageRemote) => {
        return stageRemote.startShow({
          announcement,
          artist: ArtistName.make('Björk'),
          hasOpening: true,
        });
      }, accepted);

      const expected = yield* readJson('{"Command": {"bHasOpening": true, "Artist": {"Artist": "Björk"}, "Announcement": {"Announcement": "0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef"}}}');

      deepStrictEqual(bodiesOf(requests), [stageCallOf('StartShow', expected)]);
    });
  });

  it('takes an announcement’s ID of 64 small hexadecimal digits, and nothing that is shorter, longer, in capitals or a path', () => {
    const isId = Schema.is(AnnouncementId);
    const id = pipe('0123456789abcdef', String.repeat(4));
    const short = pipe(id, String.slice(1));

    assert.isTrue(isId(id));
    assert.deepStrictEqual(Array.filter(['', short, `${id}0`, String.toUpperCase(id), `${short}g`, '../voice.wav'], isId), []);
  });

  it('takes a name of one character up to the longest the wall holds, and neither none nor one more', () => {
    const isName = Schema.is(ArtistName);
    const longest = pipe('x', String.repeat(LONGEST_ARTIST_NAME));

    assert.deepStrictEqual([isName('x'), isName(longest), isName(''), isName(`${longest}x`)], [true, true, false, false]);
  });

  // The names the stage's own Spec of its guard takes and refuses.
  it('counts a name’s letters composed, as the stage does, and refuses a name with nothing to see in words of its own', () => {
    const inPieces = 'e\u0301';
    const almost = pipe('a', String.repeat(LONGEST_ARTIST_NAME - 1));

    const taken = [pipe(inPieces, String.repeat(61)), pipe(inPieces, String.repeat(LONGEST_ARTIST_NAME)), String.concat(almost, inPieces), ' \u200dK\u3164 '];
    assert.deepStrictEqual(Array.filter(taken, Schema.is(ArtistName)), taken);

    assertFailure(requireName(`${almost}a${inPieces}`), 'Expected 1 to 120 characters');

    Array.forEach([' ', '\u00a0\u3000', '\t\n', '\u200d\u3164', ' \ufeff\u{e0041}'], (nothing) => {
      assertFailure(requireName(nothing), 'Expected something to see, not only white space or characters that show nothing by themselves');
    });
  });
});
