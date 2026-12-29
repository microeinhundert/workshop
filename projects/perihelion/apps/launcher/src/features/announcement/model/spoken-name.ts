import { Array, Function, HashMap, Option, pipe, Result, Schema, String } from 'effect';

import type { AnnouncedArtist } from '#src/features/announcement/model/announced-artist.ts';
import { knownSpokenForm } from '#src/features/announcement/model/known-names.ts';

/**
 * Every character the voice is given: the Latin letters of its own vocabulary, digits, and the signs that shape how a
 * name is said. The model splits any other letter into bytes and makes up a sound for it, and its runtime reads other
 * signs in its own way, so what is not listed here never reaches it.
 */
const READ = /^[\d '+,./A-Za-zàáâãäåçèéêíñóôöøúüăđıłşšžư-]$/u;

/**
 * Letters that lose no accent to become ones the voice reads, and how they are written without them.
 */
const REWRITTEN = HashMap.make(['Ø', 'O'], ['Đ', 'D'], ['Ł', 'L'], ['ß', 'ss'], ['ẞ', 'SS'], ['æ', 'ae'], ['Æ', 'Ae'], ['œ', 'oe'], ['Œ', 'Oe'], ['ð', 'd'], ['Ð', 'D'], ['þ', 'th'], ['Þ', 'Th'], ['’', "'"], ['‘', "'"], ['–', '-'], ['—', '-'], ['&', ' and ']);

/**
 * A letter or a digit of any script.
 */
const LETTER_OR_DIGIT = /[\p{L}\p{N}]/u;

/**
 * The most a name may weigh, a first guess by its letters at what the voice has time to say. It lets more through
 * than the Opening has room for: measured, a welcome passes five seconds from a weight of about 45 on. What holds the
 * room is the length of the welcome once it is spoken (`LONGEST_WELCOME`).
 */
const MOST_WEIGHT = 64;

/**
 * What a digit weighs beside a letter, which is read out as a word.
 */
const DIGIT_WEIGHT = 4;

/**
 * Writes one character with ones the voice reads: a letter without its accent, a blank for a sign it does not know, and
 * none for a letter it does not know, which no blank may hide.
 */
const readable = (character: string): Option.Option<string> => {
  if (READ.test(character)) {
    return Option.some(character);
  }

  const bare = pipe(character, String.normalize('NFD'), String.replaceAll(/\p{M}/gu, ''));

  if (READ.test(bare) || String.isEmpty(bare)) {
    return Option.some(bare);
  }

  return Option.orElse(HashMap.get(REWRITTEN, character), () => {
    return Option.liftPredicate(' ', () => {
      return !LETTER_OR_DIGIT.test(character);
    });
  });
};

/**
 * How long a character takes to say, in letters.
 */
const weightOf = (character: string): number => {
  if (/\d/u.test(character)) {
    return DIGIT_WEIGHT;
  }

  return 1;
};

/**
 * How many characters at the end of a name there is no time to say.
 */
const excessOf = (name: string): number => {
  const weights = Array.scan(Array.fromIterable(name), 0, (weight, character) => {
    return weight + weightOf(character);
  });

  return Array.countBy(weights, (weight) => {
    return weight > MOST_WEIGHT;
  });
};

/**
 * Takes away what a name may not begin or end with, and what stands in it more than once.
 */
const tidied = Function.flow(String.replaceAll(/([ '+,./-])\1+/gu, '$1'), String.replaceAll(/^[ '+,./-]+|[ '+,./-]+$/gu, ''));

/**
 * Why the voice cannot say a name: it has a letter the voice does not know, nothing but signs, or more than there is
 * time to say.
 */
export const SpokenFault = Schema.TaggedUnion({
  LetterUnknown: {},
  NothingToSay: {},
  TooLong: {
    /**
     * How many characters fewer would do.
     */
    excess: Schema.Int,
  },
});

/**
 * Why the voice cannot say a name.
 */
export type SpokenFault = typeof SpokenFault.Type;

/**
 * Takes a name in letters the voice reads where it has something to say and can be said in time.
 */
const requireInTime = (name: string): Result.Result<string, SpokenFault> => {
  if (!LETTER_OR_DIGIT.test(name)) {
    return Result.fail(SpokenFault.cases.NothingToSay.make({}));
  }

  const excess = excessOf(name);

  if (excess > 0) {
    return Result.fail(
      SpokenFault.cases.TooLong.make({
        excess,
      }),
    );
  }

  return Result.succeed(name);
};

/**
 * Writes a name so that the voice reads it, or says why it cannot.
 */
const requireSayable = (name: string): Result.Result<string, SpokenFault> => {
  return pipe(
    name,
    // Letters in a style of their own, such as wide ones, are plain letters.
    String.normalize('NFKC'),
    // Signs that stand for a letter.
    String.replaceAll(/(?<=\p{L})!(?=\p{L})/gu, 'i'),
    String.replaceAll(/\$(?=\p{L})|(?<=\p{L})\$/gu, 's'),
    Array.fromIterable,
    Array.map(readable),
    Option.all,
    Result.fromOption(() => {
      return SpokenFault.cases.LetterUnknown.make({});
    }),
    Result.map(Function.flow(Array.join(''), tidied)),
    Result.flatMap(requireInTime),
  );
};

/**
 * What keeps the voice from saying a name as it is written, none where it can.
 */
export const spokenFault = (name: string): Option.Option<SpokenFault> => {
  return Result.getFailure(requireSayable(name));
};

/**
 * How a name is said, in a person's own words, which the voice can say.
 */
export const SaidName = Schema.String.check(
  Schema.makeFilter(Function.flow(spokenFault, Option.isNone), {
    expected: 'a name the voice can say',
  }),
);

/**
 * What the voice says for an artist: what the person wrote it is said as, or else the form that is known for the name,
 * or else the name. None where the voice can say none of them, and the generic words are said instead.
 */
export const spokenName = ({ name, sayAs }: AnnouncedArtist): Option.Option<string> => {
  return pipe(
    Option.flatMap(sayAs, Function.flow(requireSayable, Result.getSuccess)),
    Option.orElse(() => {
      return knownSpokenForm(name);
    }),
    Option.orElse(() => {
      return Result.getSuccess(requireSayable(name));
    }),
  );
};
