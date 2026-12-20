/**
 * A count with its noun, in the singular for one and in the plural otherwise (`1 file`, `0 files`, `2 files`).
 */
export const counted = (count: number, singular: string, plural = `${singular}s`) => {
  return `${count} ${count === 1 ? singular : plural}`;
};
