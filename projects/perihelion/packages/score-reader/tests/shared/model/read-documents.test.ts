import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { TrackId } from '@microeinhundert/perihelion-remote-control';
import { Music, scoreFor } from '@microeinhundert/perihelion-score';
import { Array, Effect, Option, Schema, String } from 'effect';

import { readMusic, scoreReaderFor } from '#src/shared/model/read-documents.ts';
import { exampleText } from '#tests/helpers/format-files.ts';

/**
 * The Track of the example that the tests change.
 */
const TRACK = TrackId.make('ef7f372ade801a86f09a4dcf653ed8930113656e3d4a64cb0f6682c3eb9cd830');

/**
 * Files of a Score that the Stage could not play, each by what is changed in the example and what it is refused for.
 */
const REFUSED = [
  {
    from: '"Version": 1,',
    refusals: [
      {
        message: 'the file is of version 2 of the format, and the reader knows version 1 (version-first)',
        path: 'Version',
      },
    ],
    to: '"Version": 2, "Mood": {}, "Mood": "calm",',
    what: 'another version, for that alone',
  },
  {
    from: '"Version": 1,',
    refusals: [
      {
        message: 'Expected no excess property',
        path: 'Mood',
      },
    ],
    to: '"Version": 1, "Mood": "calm",',
    what: 'a field that the format does not have',
  },
  {
    from: '"FadeInBeats": 4,',
    refusals: [
      {
        clip: 'apron-wash',
        message: 'the fade in is longer than the Clip, which lasts 16 beats (fades-in-clip)',
        path: 'Lanes[0].Clips[0].FadeInBeats',
      },
    ],
    to: '"FadeInBeats": 40,',
    what: 'a fade longer than its Clip, by the names of the file',
  },
  {
    from: '"Index": { "Index": 27 }, "Parameters": { "Color": { "Values": [{ "Preset": "Ice" }] }',
    refusals: [
      {
        clip: 'apron-wash',
        message: 'the Score brings no colour preset Snow, but Ice (known-names)',
        path: 'Lanes[0].Clips[0].Entries[2].Parameters.Color.Values[0].Preset',
      },
    ],
    to: '"Index": { "Index": 27 }, "Parameters": { "Color": { "Values": [{ "Preset": "Snow" }] }',
    what: 'an unknown name deep in an entry',
  },
  {
    from: '"Screens": [{ "Surfaces": "Wings", "Preset": "Rings" }]',
    refusals: [
      {
        message: 'the Score brings no screen preset Stars, but Rings (known-names)',
        path: 'Looks[0].Screens[0].Preset',
      },
    ],
    to: '"Screens": [{ "Surfaces": "Wings", "Preset": "Stars" }]',
    what: 'an unknown name in a Look, which is in no Clip',
  },
  {
    from: '"LengthBeats": 16,',
    refusals: [
      {
        clip: 'apron-wash',
        message: 'the object has this key twice (one-key-once)',
        path: 'Lanes[0].Clips[0].LengthBeats',
      },
    ],
    to: '"LengthBeats": 16, "LengthBeats": 16,',
    what: 'a key that stands twice',
  },
  {
    from: '"Dimmer": { "Values": [0.6] }',
    refusals: [
      {
        clip: 'apron-wash',
        message: 'an empty object says nothing: leave the field out (no-empty-object)',
        path: 'Lanes[0].Clips[0].Entries[0].Parameters.Dimmer',
      },
    ],
    to: '"Dimmer": {}',
    what: 'an empty object that the commands take as left out',
  },
  {
    from: '"LengthBeats": 16,',
    refusals: [
      {
        clip: 'apron-wash',
        message: 'Expected a finite number',
        path: 'Lanes[0].Clips[0].LengthBeats',
      },
      {
        clip: 'apron-wash',
        message: 'Expected 0.0625 to 4500',
        path: 'Lanes[0].Clips[0].LengthBeats',
      },
    ],
    to: '"LengthBeats": 1e999,',
    what: 'a number too large for a double, at its place',
  },
  {
    from: '"bIsCheered": false,',
    refusals: [
      {
        message: 'Missing key',
        path: 'Acts[0].bIsCheered',
      },
    ],
    to: '',
    what: 'a yes or no that is missing, by the name of the file',
  },
];

layer(NodeServices.layer)('The reader of a Score’s files', (it) => {
  it.effect.each([
    {
      name: 'moments',
    },
    {
      name: 'short',
    },
    {
      name: 'tempo-change',
    },
  ])('reads the music and the Score of the example $name as the Schemas do', ({ name }) => {
    return Effect.gen(function* () {
      const musicText = yield* exampleText(`${name}.music.json`);
      const scoreText = yield* exampleText(`${name}.score.json`);

      const music = yield* readMusic(musicText);
      const score = yield* scoreReaderFor(music.track)(scoreText);

      const plainMusic = yield* Schema.decodeEffect(Schema.fromJsonString(Music))(musicText);
      const plainScore = yield* Schema.decodeEffect(Schema.fromJsonString(scoreFor(music.track)))(scoreText);

      assert.deepStrictEqual(music, plainMusic);
      assert.deepStrictEqual(score, plainScore);
    });
  });

  it.effect.each(REFUSED)('refuses $what', ({ from, refusals, to }) => {
    return Effect.gen(function* () {
      const text = yield* exampleText('short.score.json');
      const failure = yield* Effect.flip(scoreReaderFor(TRACK)(String.replace(text, from, to)));

      assert.strictEqual(failure._tag, 'ScoreUnreadable');
      assert.strictEqual(failure.count, refusals.length);
      assert.deepStrictEqual(failure.refusals, refusals);
    });
  });

  it.effect('says in its message where each refusal stands and in which Clip', () => {
    return Effect.gen(function* () {
      const text = yield* exampleText('short.score.json');
      const other = TrackId.make(String.repeat('0', 64));
      const { message } = yield* Effect.flip(scoreReaderFor(other)(text));

      assert.strictEqual(message, `The Score cannot be read:\nTrack: the Score is written for another Track than ${other} (same-track)`);
    });
  });

  it.effect('tells the first hundred refusals and how many there are', () => {
    return Effect.gen(function* () {
      const wrong = Array.join(Array.replicate('{ "Kind": "Kick", "Seconds": -1, "Strength": 1 }', 150), ', ');
      const text = yield* exampleText('short.music.json');
      const failure = yield* Effect.flip(readMusic(String.replace(text, '"Onsets": [', `"Onsets": [${wrong}, `)));

      assert.strictEqual(failure._tag, 'MusicUnreadable');
      assert.strictEqual(failure.count, 150);
      assert.strictEqual(failure.refusals.length, 100);
      assert.isTrue(String.endsWith(failure.message, '\nand 50 more'));
    });
  });

  it.effect('counts what the scan of the text finds beyond the first hundred', () => {
    return Effect.gen(function* () {
      const empty = Array.join(Array.replicate('{}', 150), ', ');
      const text = yield* exampleText('short.music.json');
      const failure = yield* Effect.flip(readMusic(String.replace(text, '"Version": 1,', `"Version": 1, "Mood": [${empty}],`)));

      assert.strictEqual(failure.count, 151);
      assert.strictEqual(failure.refusals.length, 100);
    });
  });

  it.effect('tells the first refusal alone of a file with more values than any Score has', () => {
    return Effect.gen(function* () {
      const text = yield* exampleText('short.score.json');
      const wrong = String.repeat('0, ', 300_000);
      const failure = yield* Effect.flip(scoreReaderFor(TRACK)(String.replace(text, '"Lanes": [', `"Lanes": [${wrong}`)));

      assert.strictEqual(failure.count, 1);
      assert.strictEqual(failure.refusals[0]?.path, 'Lanes[0]');
    });
  });

  it.effect('repeats no more than the begin of a name that is too long', () => {
    return Effect.gen(function* () {
      const text = yield* exampleText('short.score.json');
      const long = String.repeat('a', 1000);
      const failure = yield* Effect.flip(scoreReaderFor(TRACK)(String.replace(text, '"apron-wash"', `"${long}", "${long}": 1`)));
      const cut = `${String.repeat('a', 64)}…`;

      const excess = Array.findFirst(failure.refusals, ({ message }) => {
        return message === 'Expected no excess property';
      });

      assert.deepStrictEqual(
        excess,
        Option.some({
          clip: cut,
          message: 'Expected no excess property',
          path: `Lanes[0].Clips[0].${cut}`,
        }),
      );
    });
  });

  it.effect.each([
    {
      rule: 'strict-json',
      text: '{"Version": 1,',
      what: 'a file cut short',
    },
    {
      rule: 'strict-json',
      text: '\u{FEFF}{}',
      what: 'a byte-order mark',
    },
    {
      rule: 'nesting',
      text: String.concat(String.repeat('[', 33), String.repeat(']', 33)),
      what: 'a file nested too deep',
    },
    {
      rule: 'file-size',
      text: String.repeat(' ', 4_194_305),
      what: 'a file too large',
    },
    {
      rule: 'file-size',
      text: String.repeat('€', 1_398_102),
      what: 'a file too large by its bytes alone',
    },
  ])('refuses $what as a whole', ({ rule, text }) => {
    return Effect.gen(function* () {
      const { refusals } = yield* Effect.flip(readMusic(text));

      assert.strictEqual(refusals.length, 1);
      assert.strictEqual(refusals[0]?.path, '');
      assert.include(refusals[0]?.message, `(${rule})`);
    });
  });
});
