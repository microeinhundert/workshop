import { Array, Option, pipe, Result, String } from 'effect';

import type { Catalog } from '#src/features/plugin/model/check-options.ts';
import { entriesBelow, entryAt, type PackageEntry, type PluginSnapshot, textAt } from '#src/features/plugin/model/plugin-snapshot.ts';
import { catalogDiagnostics } from '#src/features/skill/model/skill-catalog.ts';
import type { SkillDialect } from '#src/features/skill/model/skill-dialect.ts';
import { checkFrontMatter } from '#src/features/skill/model/skill-front-matter.ts';
import { referenceDiagnostics } from '#src/features/skill/model/skill-references.ts';
import { type Diagnostic, failure, isFailure, warning } from '#src/shared/model/diagnostic.ts';
import { folderOf } from '#src/shared/model/package-path.ts';

/**
 * The skills of a package to check: the package, its skills folder, the plugin's name for skill identities, the
 * catalog the flags name and the host's way of reading skills.
 */
export interface SkillsScope {
  readonly catalog: Option.Option<Catalog>;
  readonly dialect: SkillDialect;
  readonly folder: string;
  readonly pluginName: Option.Option<string>;
  readonly snapshot: PluginSnapshot;
}

/**
 * What the skill rules give: the problems found and the names of the skills without errors.
 */
export interface SkillsCheck {
  readonly diagnostics: readonly Diagnostic[];
  readonly skills: readonly string[];
}

/**
 * One skill's problems and the name its front matter declares, if any.
 */
interface SkillCheck {
  readonly diagnostics: readonly Diagnostic[];
  readonly name: Option.Option<string>;
}

/**
 * The last segment of a package path.
 */
const baseName = (path: string) => {
  return pipe(path, String.split('/'), Array.lastNonEmpty);
};

/**
 * Whether an entry sits directly in a folder.
 */
const isChildOf = (folder: string, entry: PackageEntry) => {
  return folderOf(entry.path) === folder;
};

/**
 * Requires a skill folder's `SKILL.md` to be a regular file of valid UTF-8: its text, or the problem.
 */
const requireManifestText = (snapshot: PluginSnapshot, file: string): Result.Result<string, Diagnostic> => {
  const entry = entryAt(snapshot, file);

  if (Option.isNone(entry)) {
    return Result.fail(failure('skill_manifest_missing', file, 'every skill folder needs a SKILL.md'));
  }

  if (entry.value.type !== 'file') {
    return Result.fail(failure('skill_manifest_not_regular_file', file, 'must be a regular file'));
  }

  return Result.fromOption(textAt(snapshot, file), () => {
    return failure('skill_manifest_invalid_utf8', file, 'must be valid UTF-8');
  });
};

/**
 * Checks a skill folder whose `SKILL.md` reads as text: its front matter, the host's rules for the folder and its
 * Markdown links.
 */
const checkReadableSkill = (scope: SkillsScope, folder: string, text: string): SkillCheck => {
  const frontMatter = checkFrontMatter(
    {
      conventions: scope.dialect.conventions,
      file: `${folder}/SKILL.md`,
      folder: baseName(folder),
    },
    text,
  );

  return {
    diagnostics: [
      ...frontMatter.diagnostics,
      ...scope.dialect.folderDiagnostics({
        folder,
        snapshot: scope.snapshot,
      }),
      ...referenceDiagnostics({
        folder,
        snapshot: scope.snapshot,
      }),
    ],
    name: frontMatter.name,
  };
};

/**
 * Checks a skill folder's `SKILL.md`, the host's rules for the folder and its Markdown links.
 */
const checkSkillFolder = (scope: SkillsScope, folder: string): SkillCheck => {
  return Result.match(requireManifestText(scope.snapshot, `${folder}/SKILL.md`), {
    onFailure: (diagnostic) => {
      return {
        diagnostics: [diagnostic],
        name: Option.none(),
      };
    },
    onSuccess: (text) => {
      return checkReadableSkill(scope, folder, text);
    },
  });
};

/**
 * Checks one entry of the skills folder: a visible folder is a skill, anything else is reported.
 */
const checkEntry = (scope: SkillsScope, entry: PackageEntry): SkillCheck => {
  if (entry.type !== 'directory') {
    return {
      diagnostics: [warning('skill_entry_ignored', entry.path, 'is not a folder, so it holds no skill and is ignored')],
      name: Option.none(),
    };
  }

  if (pipe(baseName(entry.path), String.startsWith('.'))) {
    return {
      diagnostics: [failure('skill_directory_hidden', entry.path, 'a skill folder name must not begin with .')],
      name: Option.none(),
    };
  }

  return checkSkillFolder(scope, entry.path);
};

/**
 * The errors of every `SKILL.md` deeper than a direct child folder of the skills folder.
 */
const nestedDiagnostics = (scope: SkillsScope) => {
  return Array.flatMap(entriesBelow(scope.snapshot, scope.folder), (entry) => {
    return pipe(
      Option.liftPredicate(entry.path, (path) => {
        return baseName(path) === 'SKILL.md' && String.split(path, '/').length > String.split(scope.folder, '/').length + 2;
      }),
      Option.map((path) => {
        return failure('skill_manifest_nested', path, 'a skill must be a direct child folder of the skills folder');
      }),
      Option.toArray,
    );
  });
};

/**
 * The names that occur more than once.
 */
const duplicatedNames = (names: readonly string[]) => {
  return Array.filter(names, (name, index) => {
    return Array.contains(Array.take(names, index), name);
  });
};

/**
 * The most characters of a `plugin:skill` identity, and the plugin that prefixes it.
 */
interface IdentityLimit {
  readonly maxIdentity: number;
  readonly plugin: string;
}

/**
 * The errors of identities longer than the host's limit, for a plugin with a name.
 */
const lengthDiagnostics = (scope: SkillsScope, limit: IdentityLimit, names: readonly string[]): readonly Diagnostic[] => {
  return Array.flatMap(names, (name) => {
    return pipe(
      Option.liftPredicate(`${limit.plugin}:${name}`, (identity) => {
        return identity.length > limit.maxIdentity;
      }),
      Option.map((identity) => {
        return failure('skill_identity_too_long', `${scope.folder}/${name}/SKILL.md`, `skill identity ${identity} must be ${limit.maxIdentity} characters or fewer`);
      }),
      Option.toArray,
    );
  });
};

/**
 * The errors of skill identities: each `plugin:skill` must fit the host's limit, where it sets one, and be unique.
 */
const identityDiagnostics = (scope: SkillsScope, names: readonly string[]): readonly Diagnostic[] => {
  const tooLong = pipe(
    Option.all([scope.pluginName, scope.dialect.maxIdentity]),
    Option.match({
      onNone: Array.empty<Diagnostic>,
      onSome: ([plugin, maxIdentity]) => {
        return lengthDiagnostics(
          scope,
          {
            maxIdentity,
            plugin,
          },
          names,
        );
      },
    }),
  );

  const duplicates = Array.map(Array.dedupe(duplicatedNames(names)), (name) => {
    return failure('skill_identity_duplicate', scope.folder, `more than one skill is named ${name}`);
  });

  return [...tooLong, ...duplicates];
};

/**
 * The name of a skill without errors, as a list of one, or an empty list.
 */
const validName = (check: SkillCheck): readonly string[] => {
  if (Array.some(check.diagnostics, isFailure)) {
    return [];
  }

  return Option.toArray(check.name);
};

/**
 * The checks of the skills folder's direct entries, one each.
 */
const entryChecks = (scope: SkillsScope): readonly SkillCheck[] => {
  return pipe(
    entriesBelow(scope.snapshot, scope.folder),
    Array.flatMap((entry) => {
      return pipe(
        Option.liftPredicate(entry, (candidate) => {
          return isChildOf(scope.folder, candidate);
        }),
        Option.map((child) => {
          return checkEntry(scope, child);
        }),
        Option.toArray,
      );
    }),
  );
};

/**
 * The diagnostics of the catalog skill the flags name, none when they name no catalog.
 */
const scopeCatalogDiagnostics = (scope: SkillsScope): readonly Diagnostic[] => {
  return Option.match(scope.catalog, {
    onNone: Array.empty<Diagnostic>,
    onSome: (value) => {
      return catalogDiagnostics({
        catalog: value,
        folder: scope.folder,
        snapshot: scope.snapshot,
      });
    },
  });
};

/**
 * Checks every skill of the skills folder: discovery, `SKILL.md`, the host's rules for each folder, links, identities
 * and, when the flags name one, the catalog skill.
 */
export const checkSkills = (scope: SkillsScope): SkillsCheck => {
  const checks = entryChecks(scope);

  const names = Array.flatMap(checks, (check) => {
    return Option.toArray(check.name);
  });

  return {
    diagnostics: [
      ...Array.flatMap(checks, (check) => {
        return check.diagnostics;
      }),
      ...nestedDiagnostics(scope),
      ...identityDiagnostics(scope, names),
      ...scopeCatalogDiagnostics(scope),
    ],
    skills: Array.flatMap(checks, validName),
  };
};
