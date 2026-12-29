/**
 * Puts a text on the clipboard, which the window allows its page and nothing else.
 */
export const copyText = (text: string): Promise<void> => {
  return navigator.clipboard.writeText(text);
};
