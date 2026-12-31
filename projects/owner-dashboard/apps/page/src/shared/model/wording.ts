/**
 * A number with its noun. A line never ends between the two.
 */
export const countOf = (count: number, singular: string, plural: string): string => {
  return `${count}\u00A0${count === 1 ? singular : plural}`;
};
