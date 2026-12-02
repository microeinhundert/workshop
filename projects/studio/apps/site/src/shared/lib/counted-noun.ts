/**
 * A count with its noun, plural unless the count is exactly one: `1 image`, `4 images`.
 */
export const countedNoun = (count: number, noun: string) => {
  if (count === 1) {
    return `1 ${noun}`;
  }

  return `${count} ${noun}s`;
};
