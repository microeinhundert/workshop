/**
 * A number with its noun.
 */
export const countOf = (count: number, singular: string, plural: string): string => {
  return `${count} ${count === 1 ? singular : plural}`;
};
