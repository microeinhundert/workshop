import { assert, describe, it } from '@effect/vitest';
import { deepStrictEqual } from '@effect/vitest/utils';
import { Array, Effect, pipe, Schema, String, Struct } from 'effect';

import { AnnouncementId, ArtistName, LONGEST_ARTIST_NAME } from '#src/shared/model/show-start.ts';
import { answered, bodiesOf } from '#tests/helpers/scripted-remote-control.ts';
import { readJson, sessionQuotes, stageCallOf } from '#tests/helpers/session-quotes.ts';
import { accepted, againstRemote } from '#tests/helpers/stage-remote-fixtures.ts';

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
      const { firstState } = yield* sessionQuotes;

      const { result } = yield* againstRemote(
        (stageRemote) => {
          return stageRemote.state;
        },
        () => {
          return answered(200, {
            ReturnValue: Struct.assign(firstState.ReturnValue, {
              OpeningSecondsLeft: 12.5,
              Phase: 'Opening',
              Seconds: 0,
            }),
          });
        },
      );

      assert.deepStrictEqual([result.phase, result.openingSecondsLeft, result.seconds], ['opening', 12.5, 0]);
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
});
