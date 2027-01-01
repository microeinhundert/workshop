// @public-surface: part of Perihelion's public surface, so a change here updates its docs in the same change.

/**
 * The longest a Score plays, and so a Track, seconds: fifteen minutes. The limits of a
 * Score are the same whatever Score plays, and the format of a Score keeps to them too.
 */
export const LONGEST_SCORE = 900;

/**
 * The longest a Show plays, seconds: ninety minutes, with the pauses between its Tracks.
 */
export const LONGEST_SHOW = 5400;

/**
 * The most Tracks of a Show.
 */
export const MOST_TRACKS = 100;

/**
 * The fastest tempo of the show clock and of a Score's music, beats a minute.
 */
export const FASTEST_TEMPO = 300;

/**
 * The most beats of a Score: the longest one's at the fastest tempo.
 */
export const MOST_BEATS = (LONGEST_SCORE * FASTEST_TEMPO) / 60;

/**
 * How many beats the stage counts as a bar.
 */
export const BEATS_PER_BAR = 4;

/**
 * The most Acts of a Score.
 */
export const MOST_ACTS = 64;
