import { Array, pipe, String } from 'effect';

/**
 * Fills a text's placeholder: each one becomes the given value as it is. `String.replaceAll`
 * would expand `$$` and `$&` in the value, which a file's name may hold.
 */
export const fillPlaceholder = (placeholder: string, value: string) => {
  return (text: string) => {
    return pipe(text, String.split(placeholder), Array.join(value));
  };
};
