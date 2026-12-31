import { Array, Function, Match, Number, Option, pipe, Schema } from 'effect';

/**
 * What of a Track's music a sound is made from: how long it is, and what sounds in it when, and how strongly. Not the
 * schema of the Score's package, which would load the Remote Control client with it, as no command on files does.
 */
export const HeardMusic = Schema.Struct({
  LengthSeconds: Schema.Finite,
  Onsets: Schema.Array(
    Schema.Struct({
      Kind: Schema.Literals(['Kick', 'Snare', 'Hat', 'Other']),
      Seconds: Schema.Finite,
      Strength: Schema.Finite,
    }),
  ),
});

/**
 * What a sound is made from ({@link HeardMusic}).
 */
type HeardMusic = typeof HeardMusic.Type;

/**
 * An Onset of the music, by what sounds.
 */
type HeardOnset = HeardMusic['Onsets'][number];

/**
 * How many samples a second of the sound has.
 */
const SAMPLE_RATE = 48_000;

/**
 * How many bytes a sample has.
 */
const SAMPLE_BYTES = 2;

/**
 * The largest sample: 16 bits with their sign.
 */
const LOUDEST_SAMPLE = 32_767;

/**
 * How loud one Onset is at most, so that several at once stay below the loudest sample.
 */
const ONSET_LEVEL = 0.45;

/**
 * A wave of so many turns.
 */
const waveAt = (turns: number) => {
  return Math.sin(2 * Math.PI * turns);
};

/**
 * Noise that is the same each time, -1 to 1, so that the same music always gives the same sound, with the same ID.
 */
const noiseAt = (sample: number) => {
  const scattered = Math.sin(sample * 12.9898) * 43_758.5453;

  return 2 * (scattered - Math.floor(scattered)) - 1;
};

/**
 * How loud something is so many seconds after it began, at a sample of the sound, -1 to 1.
 */
type Voice = (seconds: number, sample: number) => number;

/**
 * How a kind of Onset sounds: a drum that falls in pitch, a rattle over
 * a drum, a short hiss, and a plain tone for what is none of these.
 */
const voiceOf = Match.type<HeardOnset['Kind']>().pipe(
  Match.withReturnType<Voice>(),
  Match.when('Kick', () => {
    return (seconds) => {
      return waveAt(50 * seconds + 4 * (1 - Math.exp(-30 * seconds))) * Math.exp(-9 * seconds);
    };
  }),
  Match.when('Snare', () => {
    return (seconds, sample) => {
      return (0.6 * noiseAt(sample) + 0.4 * waveAt(190 * seconds)) * Math.exp(-16 * seconds);
    };
  }),
  Match.when('Hat', () => {
    return (seconds, sample) => {
      return ((noiseAt(sample) - noiseAt(sample - 1)) / 2) * Math.exp(-45 * seconds);
    };
  }),
  Match.when('Other', () => {
    return (seconds) => {
      return waveAt(440 * seconds) * Math.exp(-7 * seconds);
    };
  }),
  Match.exhaustive,
);

/**
 * What something adds to a sample of the sound.
 */
type HeardAt = (sample: number) => number;

/**
 * What an Onset adds to each sample of the sound, nothing before it begins.
 */
const heardOf = ({ Kind, Seconds, Strength }: HeardOnset): HeardAt => {
  const voice = voiceOf(Kind);

  return (sample: number) => {
    const after = sample / SAMPLE_RATE - Seconds;

    if (after < 0) {
      return 0;
    }

    return ONSET_LEVEL * Strength * voice(after, sample);
  };
};

/**
 * What the Onsets that may be heard at a sample sound like together, as the sample itself.
 */
const sampleOf = (onsets: readonly HeardAt[], sample: number) => {
  const level = Array.reduce(onsets, 0, (sum, heardAt) => {
    return sum + heardAt(sample);
  });

  const held = Number.clamp(level, {
    maximum: 1,
    minimum: -1,
  });

  return Math.round(held * LOUDEST_SAMPLE);
};

/**
 * The samples of a sound made for a music. An Onset is silent a second after it
 * began, so a sample is made from those of its own second and of the one before.
 */
const samplesOf = ({ LengthSeconds, Onsets }: HeardMusic) => {
  const heard = Array.makeBy(Math.ceil(LengthSeconds), (second) => {
    const near = Array.filter(Onsets, ({ Seconds }) => {
      return Seconds >= second - 1 && Seconds < second + 1;
    });

    return Array.map(near, heardOf);
  });

  return new Int16Array(Math.round(LengthSeconds * SAMPLE_RATE)).map((_, sample) => {
    return pipe(
      Array.get(heard, Math.floor(sample / SAMPLE_RATE)),
      Option.match({
        onNone: Function.constant(0),
        onSome: (onsets) => {
          return sampleOf(onsets, sample);
        },
      }),
    );
  });
};

/**
 * A word of a WAV file's head.
 */
const word = (text: string): readonly number[] => {
  return [...new TextEncoder().encode(text)];
};

/**
 * A number of a WAV file's head in so many bytes, its lowest first.
 */
const numberIn = (bytes: number, value: number) => {
  return Array.makeBy(bytes, (index) => {
    return Math.floor(value / 256 ** index) % 256;
  });
};

/**
 * The head of a WAV file of one channel of 16-bit samples, before so many bytes of them.
 */
const headOf = (soundBytes: number): readonly number[] => {
  const format = [...numberIn(2, 1), ...numberIn(2, 1), ...numberIn(4, SAMPLE_RATE), ...numberIn(4, SAMPLE_RATE * SAMPLE_BYTES), ...numberIn(2, SAMPLE_BYTES), ...numberIn(2, 8 * SAMPLE_BYTES)];
  const parts = [...word('WAVEfmt '), ...numberIn(4, format.length), ...format, ...word('data'), ...numberIn(4, soundBytes)];

  return [...word('RIFF'), ...numberIn(4, parts.length + soundBytes), ...parts];
};

/**
 * A sound made for a music, as a WAV file: each Onset sounds when and as strongly as the music says.
 */
export const soundOf = (music: HeardMusic): Uint8Array => {
  // Every machine the stage runs on keeps the lowest byte of a number first, as a WAV file does.
  const samples = new Uint8Array(samplesOf(music).buffer);
  const head = headOf(samples.length);
  const file = new Uint8Array(head.length + samples.length);

  file.set(head);
  file.set(samples, head.length);

  return file;
};
