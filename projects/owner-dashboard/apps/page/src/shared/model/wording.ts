/**
 * A number with its noun. A line never ends between the two.
 */
export const countOf = (count: number, singular: string, plural: string): string => {
  return `${count}\u00A0${count === 1 ? singular : plural}`;
};

/**
 * What has to happen first.
 */
export const waitsWords = (what: string): string => {
  return `Waits for: ${what}.`;
};

/**
 * What cannot go on without the owner.
 */
export const holdsWords = (what: string): string => {
  return `Until you do it, this stands still: ${what}.`;
};
