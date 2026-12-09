import { Array, Equal, Function, Match, Option, pipe, Record, Schema, String } from 'effect';

import type { PendingChangeset } from '#src/shared/model/changeset.ts';

/**
 * A file a pull request (or the commits since a release) changed, by its path relative to the repository root, with
 * its text before and after.
 */
export interface FileChange {
  /**
   * Its text after the change; none where the change deleted it, or where its content was not read.
   */
  readonly after: Option.Option<string>;
  /**
   * Its text before the change; none where the change created it, or where its content was not read.
   */
  readonly before: Option.Option<string>;
  readonly path: string;
}

/**
 * The folder of the repository's changesets, release metadata that no artifact ships: added by a contributor, deleted
 * (or moved to `pre/`) by versioning.
 */
const CHANGESET_FOLDER = '.changeset/';

/**
 * The file of a pending changeset of `.changeset/`, relative to the repository root.
 */
export const changesetFile = (changeset: PendingChangeset) => {
  return `${CHANGESET_FOLDER}${changeset.id}.md`;
};

/**
 * The manifest fields whose ranges of the repository's own workspaces versioning moves.
 */
const DEPENDENCY_FIELDS = ['dependencies', 'devDependencies', 'optionalDependencies', 'peerDependencies'];

/**
 * The names of the files whose content decides whether versioning wrote them.
 */
const JUDGED_FILES = ['CHANGELOG.md', 'package.json'];

/**
 * A version section's heading in a changelog, as Changesets writes one.
 */
const SECTION_HEADING = /^## /mu;

/**
 * The text of a JSON object, none for any other text.
 */
const decodeObject = Schema.decodeUnknownOption(Schema.fromJsonString(Schema.JsonObject));

/**
 * A JSON value that is an object, none for any other value.
 */
const asObject = Schema.decodeUnknownOption(Schema.JsonObject);

/**
 * A map of dependencies without the ranges of the given workspaces, each dependency itself kept.
 */
const withoutWorkspaceRanges = (workspaces: readonly string[], value: Schema.Json): Schema.Json => {
  return Option.match(asObject(value), {
    onNone: Function.constant(value),
    onSome: Record.map((range, name) => {
      if (Array.contains(workspaces, name)) {
        return '';
      }

      return range;
    }),
  });
};

/**
 * A manifest's fields without what versioning writes (its `version`, and the range of each dependency on a workspace
 * of the repository); none for a text that is no JSON object.
 */
const withoutVersioning = (workspaces: readonly string[]) => {
  return (text: string) => {
    return Option.map(decodeObject(text), (fields) => {
      return pipe(
        fields,
        Record.remove('version'),
        Record.map((value, key) => {
          if (!Array.contains(DEPENDENCY_FIELDS, key)) {
            return value;
          }

          return withoutWorkspaceRanges(workspaces, value);
        }),
      );
    });
  };
};

/**
 * Whether two manifests differ only in what versioning writes; a text that is no JSON object never does.
 */
const manifestsMatch = (workspaces: readonly string[], before: string, after: string) => {
  const normalize = withoutVersioning(workspaces);

  return Option.exists(Option.all([normalize(before), normalize(after)]), ([old, current]) => {
    return Equal.equals(old, current);
  });
};

/**
 * A changelog split into what precedes its first version section and its version sections, each trimmed.
 */
const changelogParts = (text: string) => {
  const parts = String.split(text, SECTION_HEADING);

  return {
    preamble: String.trim(Array.headNonEmpty(parts)),
    sections: Array.map(Array.tailNonEmpty(parts), String.trim),
  };
};

/**
 * Whether a changelog's change only adds version sections: its heading and every section of the old text are still
 * there as written; any new changelog counts.
 */
const changelogGrew = (before: Option.Option<string>, after: string) => {
  return Option.match(before, {
    onNone: Function.constTrue,
    onSome: (old) => {
      const previous = changelogParts(old);
      const current = changelogParts(after);

      if (previous.preamble !== current.preamble) {
        return false;
      }

      return Array.every(previous.sections, (section) => {
        return Array.contains(current.sections, section);
      });
    },
  });
};

/**
 * The name of a file, after its last slash.
 */
const fileName = (path: string) => {
  return Array.lastNonEmpty(String.split(path, '/'));
};

/**
 * Whether a change's texts are needed to tell whether versioning wrote it: a manifest or a changelog.
 */
export const isJudgedByContent = (path: string) => {
  return Array.contains(JUDGED_FILES, fileName(path));
};

/**
 * Whether versioning wrote a change, judged by its content, so that a release pull request passes the check while hand
 * edits on its branch are still checked: a manifest whose only change is its `version` and the ranges of the
 * repository's own workspaces (`workspaces`, by package name), a changelog that only gained version sections, and any
 * change to `.changeset/`, the release metadata versioning consumes and no artifact ships.
 */
export const isVersioningWrite = (change: FileChange, workspaces: readonly string[]): boolean => {
  if (pipe(change.path, String.startsWith(CHANGESET_FOLDER))) {
    return true;
  }

  return Match.value(fileName(change.path)).pipe(
    Match.when('package.json', () => {
      return Option.exists(Option.all([change.before, change.after]), ([before, after]) => {
        return manifestsMatch(workspaces, before, after);
      });
    }),
    Match.when('CHANGELOG.md', () => {
      return Option.exists(change.after, (after) => {
        return changelogGrew(change.before, after);
      });
    }),
    Match.orElse(Function.constFalse),
  );
};
