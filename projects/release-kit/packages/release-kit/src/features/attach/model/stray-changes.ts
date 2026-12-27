import { Array, String } from 'effect';

/**
 * The changed files that are none of the given paths and lie in none of them.
 */
export const strayChanges = (changed: readonly string[], built: readonly string[]) => {
  return Array.filter(changed, (file) => {
    return !Array.some(built, (path) => {
      return file === path || String.startsWith(file, `${path}/`);
    });
  });
};
