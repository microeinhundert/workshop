/**
 * Encodes text as UTF-8.
 */
const UTF8 = new TextEncoder();

/**
 * The bytes of a Version list that its signature covers.
 */
export const listBytes = (list: string) => {
  return UTF8.encode(list);
};
