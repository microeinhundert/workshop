import { Array, Function, HashMap, Option, pipe, Predicate, String } from 'effect';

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
 * The most a name may weigh: about five seconds of speech, which is what the Opening has room for.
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
 * How long a name takes to say, in letters.
 */
const weightOf = (name: string) => {
  const digits = pipe(name, String.replaceAll(/\D/gu, ''), String.length);

  return String.length(name) + digits * (DIGIT_WEIGHT - 1);
};

/**
 * Takes away what a name may not begin or end with, and what stands in it more than once.
 */
const tidied = Function.flow(String.replaceAll(/([ '+,./-])\1+/gu, '$1'), String.replaceAll(/^[ '+,./-]+|[ '+,./-]+$/gu, ''));

/**
 * Whether a name has something to say and can be said in time.
 */
const isSayable: Predicate.Predicate<string> = Predicate.and(
  (name) => {
    return LETTER_OR_DIGIT.test(name);
  },
  (name) => {
    return weightOf(name) <= MOST_WEIGHT;
  },
);

/**
 * Writes a name so that the voice reads it, none where it has a letter the voice does not know, nothing but signs, or
 * more than there is time to say.
 */
const sayable = (name: string): Option.Option<string> => {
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
    Option.map(Function.flow(Array.join(''), tidied)),
    Option.filter(isSayable),
  );
};

/**
 * What the voice says for an artist: what the person wrote it is said as, or else the form that is known for the name,
 * or else the name. None where the voice can say none of them, and the generic words are said instead.
 */
export const spokenName = ({ name, sayAs }: AnnouncedArtist): Option.Option<string> => {
  return pipe(
    Option.flatMap(sayAs, sayable),
    Option.orElse(() => {
      return knownSpokenForm(name);
    }),
    Option.orElse(() => {
      return sayable(name);
    }),
  );
};
