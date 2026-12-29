import { Array, pipe, Struct } from 'effect';

/**
 * A message a screen reader read out by itself, and how many times the person had pressed a key or the pointer by
 * then: the same words after one more press answer that press, and are no repeat.
 */
export interface Spoken {
  readonly after: number;
  readonly words: string;
}

/**
 * What a screen reader said more than once with nothing done in between, each a line of a failed test.
 */
export const spokenTwice = (heard: readonly Spoken[]): readonly string[] => {
  const again = Array.filter(heard, ({ after, words }, index) => {
    return Array.some(Array.take(heard, index), (earlier) => {
      return earlier.after === after && earlier.words === words;
    });
  });

  return pipe(
    again,
    Array.map(Struct.get('words')),
    Array.dedupe,
    Array.map((words) => {
      return `"${words}" is read out more than once, with nothing done in between`;
    }),
  );
};
