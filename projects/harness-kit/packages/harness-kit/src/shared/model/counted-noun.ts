/**
 * A count with the regular noun it counts, in the plural for
 * every count but one: `1 more location`, `16 more locations`.
 */
export const countedNoun = (count: number, noun: string) => {
  if (count === 1) {
    return `1 ${noun}`;
  }

  return `${count} ${noun}s`;
};
