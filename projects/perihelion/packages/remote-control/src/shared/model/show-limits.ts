// @public-surface: part of Perihelion's public surface, so a change here updates its docs in the same change.

/**
 * The longest a Score plays, seconds: fifteen minutes. The limits here are
 * the same whatever Score plays, and the format of a Score keeps to them too.
 */
export const LONGEST_SHOW = 900;

/**
 * The fastest tempo of the show clock and of a Score's music, beats a minute.
 */
export const FASTEST_TEMPO = 300;

/**
 * The most beats of a Score: the longest one's at the fastest tempo.
 */
export const MOST_BEATS = (LONGEST_SHOW * FASTEST_TEMPO) / 60;

/**
 * How many beats the stage counts as a bar.
 */
export const BEATS_PER_BAR = 4;

/**
 * The most Acts of a Score.
 */
export const MOST_ACTS = 64;
