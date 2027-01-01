import { checkConstructor, NoOptionsSchema, type TextFile } from '@microeinhundert/workspace-checks';
import { Array, Effect, HashSet, Predicate, Struct } from 'effect';

import { inlineObjectLines } from '#src/features/workspace/lib/json-configuration.ts';
import { ownFiles } from '#src/shared/lib/own-files.ts';

/**
 * A JSON file, with its folder and the slash after it, which the repository root has none of.
 */
const JSON_FILE = /^(?<folder>(?:.*\/)?)[^/]+\.jsonc?$/u;

/**
 * The JSON files beside a package manifest, where the tools look for their configuration, the manifests included.
 */
const configurationFiles = (files: readonly TextFile[]): readonly TextFile[] => {
  const paths = HashSet.fromIterable(Array.map(files, Struct.get('path')));

  return Array.filter(files, ({ path }) => {
    const folder = JSON_FILE.exec(path)?.groups?.folder;

    return Predicate.isNotUndefined(folder) && HashSet.has(paths, `${folder}package.json`);
  });
};

/**
 * The findings of a file: each line that holds an object on one line.
 */
const fileFindings = ({ path, text }: TextFile) => {
  return Array.map(inlineObjectLines(text), (line) => {
    return {
      fix: 'Break the line after the `{` and format the file with `npx vp fmt <file>`, which puts each property on a line of its own.',
      message: `Line ${line} of ${path} holds an object whose properties are not each on a line of their own.`,
      subject: `${path}:${line}`,
    };
  });
};

/**
 * Builds the `json-configuration` Check: every object of a JSON configuration file has each property on a line of its
 * own. The formatter keeps an object on one line where it finds it so and has no setting against it, and Oxlint reads
 * no JSON. A configuration file is one beside a `package.json`; an example's messages and a test's data are left alone.
 */
export const JSON_CONFIGURATION_CONSTRUCTOR = checkConstructor({
  make: (_options, entry) => {
    return {
      id: entry.id,
      run: (context) => {
        return Effect.succeed(Array.flatMap(configurationFiles(ownFiles(context.files)), fileFindings));
      },
    };
  },
  name: 'json-configuration',
  options: NoOptionsSchema,
});
