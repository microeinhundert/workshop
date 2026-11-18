import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';

/**
 * Reads the bundled packages' licenses into one `/*!` banner comment.
 * Minifiers preserve `/*!` comments, so the licenses survive in the shipped bundles.
 */
export const readLicenses = async (root: string, packages: readonly string[]): Promise<string> => {
  const licenses = await Promise.all(
    packages.map(async (name) => {
      return await readFile(resolve(root, 'node_modules', name, 'LICENSE'), 'utf8');
    }),
  );

  return `/*!\n${licenses.join('\n')}\n*/`;
};
