/**
 * What the page may do with the clipboard, reading it and writing to it, without doing either: the clipboard of whoever
 * runs the tests stays as it is. It runs in the page, as text: TypeScript's list of permissions has neither.
 */
export const CLIPBOARD_IN_PAGE = `
  Promise.all(
    ['clipboard-read', 'clipboard-write'].map(async (name) => {
      return (await navigator.permissions.query({ name })).state;
    }),
  )
`;
