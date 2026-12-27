import type { TextFile } from '@microeinhundert/workspace-checks';
import { Array, Function, Option, pipe, Record, Schema, String } from 'effect';

/**
 * The lock of the vendored skills, relative to the repository root, whose folders the Checks leave out.
 */
const SKILLS_LOCK = 'skills-lock.json';

/**
 * The part of `skills-lock.json` that names the vendored skills: its `skills` map, by the skill's folder name.
 */
const SkillsLockSchema = Schema.fromJsonString(
  Schema.Struct({
    skills: Schema.Record(Schema.String, Schema.Unknown),
  }),
);

/**
 * Decodes the text of `skills-lock.json` to its skills, none where it does not hold a `skills` map.
 */
const decodeSkillsLock = Schema.decodeOption(SkillsLockSchema);

/**
 * The folders of the vendored skills that a `skills-lock.json` names (`.agents/skills/<name>/`), each with its
 * trailing slash; none for a lock that does not decode.
 */
const vendoredSkillFolders = (lock: string): readonly string[] => {
  return pipe(
    decodeSkillsLock(lock),
    Option.match({
      onNone: Function.constant<readonly string[]>([]),
      onSome: ({ skills }) => {
        return Array.map(Record.keys(skills), (name) => {
          return `.agents/skills/${name}/`;
        });
      },
    }),
  );
};

/**
 * The files that are the repository's own to change: all but those in the folders of the skills `skills-lock.json`
 * vendors.
 */
export const ownFiles = (files: readonly TextFile[]): readonly TextFile[] => {
  const vendored = pipe(
    Array.findFirst(files, ({ path }) => {
      return path === SKILLS_LOCK;
    }),
    Option.match({
      onNone: Function.constant<readonly string[]>([]),
      onSome: ({ text }) => {
        return vendoredSkillFolders(text);
      },
    }),
  );

  return Array.filter(files, ({ path }) => {
    return !Array.some(vendored, (folder) => {
      return pipe(path, String.startsWith(folder));
    });
  });
};
