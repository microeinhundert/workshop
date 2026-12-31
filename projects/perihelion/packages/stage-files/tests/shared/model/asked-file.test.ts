import { describe, it } from '@effect/vitest';
import { assertNone, assertSome } from '@effect/vitest/utils';
import { AnnouncementId, MusicId, ScoreId, TrackId } from '@microeinhundert/perihelion-remote-control/stage-terms';
import { String } from 'effect';

import { AskedFile, askedFile } from '#src/shared/model/asked-file.ts';

/**
 * A text that is an ID.
 */
const ID = String.repeat('0123456789abcdef', 4);

describe('Addresses of the files of a Stage', () => {
  it('names each part of an Announcement, the sound and the music of a Track, and a Score', () => {
    assertSome(
      askedFile(`/${ID}/greeting.wav`),
      AskedFile.cases.AnnouncementSound.make({
        id: AnnouncementId.make(ID),
        part: 'greeting',
      }),
    );
    assertSome(
      askedFile(`/${ID}/welcome.wav`),
      AskedFile.cases.AnnouncementSound.make({
        id: AnnouncementId.make(ID),
        part: 'welcome',
      }),
    );
    assertSome(
      askedFile(`/tracks/${ID}/sound.wav`),
      AskedFile.cases.TrackSound.make({
        id: TrackId.make(ID),
      }),
    );
    assertSome(
      askedFile(`/music/${ID}.json`),
      AskedFile.cases.Music.make({
        id: MusicId.make(ID),
      }),
    );
    assertSome(
      askedFile(`/scores/${ID}.json`),
      AskedFile.cases.Score.make({
        id: ScoreId.make(ID),
      }),
    );
  });

  it.each([
    { address: '' },
    { address: '/' },
    { address: '/tracks' },
    { address: '/tracks/' },
    { address: '/scores/' },
    {
      address: `/${ID}`,
    },
    {
      address: `/${ID}.json`,
    },
    {
      address: `/${ID}/sound.wav`,
    },
    {
      address: `/${ID}/other.wav`,
    },
    {
      address: `/tracks/${ID}`,
    },
    {
      address: `/tracks/${ID}/`,
    },
    {
      address: `/tracks/${ID}/greeting.wav`,
    },
    {
      address: `/tracks/${ID}/music.wav`,
    },
    {
      address: `/tracks/${ID}/music.json`,
    },
    {
      address: `/music/${ID}`,
    },
    {
      address: `/music/${ID}/music.json`,
    },
    {
      address: `/music/${ID}0.json`,
    },
    {
      address: `/music/${ID}.json?name=other`,
    },
    { address: '/music/nightdrive.json' },
    { address: '/music/..%2Freports.json' },
    {
      address: `/tracks/${ID}/sound.wav/`,
    },
    {
      address: `/tracks/${ID}/sound.wav/more`,
    },
    {
      address: `/tracks/${ID}/sound.wav?name=other`,
    },
    {
      address: `/tracks/${ID}/sound.wav#other`,
    },
    {
      address: `/tracks/${ID}/../${ID}/sound.wav`,
    },
    {
      address: `/tracks/${ID}/%73ound.wav`,
    },
    {
      address: `//tracks/${ID}/sound.wav`,
    },
    {
      address: `/tracks/${String.toUpperCase(ID)}/sound.wav`,
    },
    {
      address: `/tracks/${ID}0/sound.wav`,
    },
    {
      address: `/tracks/${String.slice(ID, 1)}/sound.wav`,
    },
    {
      address: `/tracks/${ID}\n/sound.wav`,
    },
    { address: '/tracks/nightdrive/sound.wav' },
    { address: '/tracks/../sound.wav' },
    { address: '/tracks/..%2F..%2Fetc/sound.wav' },
    { address: '/tracks/%2Fetc%2Fpasswd/sound.wav' },
    {
      address: `/scores/${ID}`,
    },
    {
      address: `/scores/${ID}/`,
    },
    {
      address: `/scores/${ID}.json/`,
    },
    {
      address: `/scores/${ID}.JSON`,
    },
    {
      address: `/scores/${ID}0.json`,
    },
    {
      address: `/scores/${ID}%00.json`,
    },
    { address: '/scores/nightdrive.json' },
    { address: '/scores/../reports.json' },
    { address: '/scores/..%2Freports.json' },
    {
      address: `http://127.0.0.1/scores/${ID}.json`,
    },
  ])('names nothing with $address', ({ address }) => {
    assertNone(askedFile(address));
  });
});
