/**
 * How many times in a row a stop is blocked for the same thing before the session may stop: what still objects after
 * three tries (a flaky or never-passing test) is left to CI instead of keeping the session busy.
 */
export const MAX_BLOCKS = 3;

/**
 * What an objection to a new state does to the stop: `blocks` it, `gives-up` on
 * it with a note, or `lets-go` of it without a word, since the note was given.
 */
export type BlockAnswer = 'blocks' | 'gives-up' | 'lets-go';

/**
 * What an objection to a new state does after the given number of blocks in a row: it blocks up to {@link MAX_BLOCKS}
 * times, then gives up once, then stays quiet until a pass starts the count again.
 */
export const blockAnswer = (blocks: number): BlockAnswer => {
  if (blocks < MAX_BLOCKS) {
    return 'blocks';
  }

  if (blocks === MAX_BLOCKS) {
    return 'gives-up';
  }

  return 'lets-go';
};
