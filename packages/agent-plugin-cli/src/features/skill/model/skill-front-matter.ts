import { Array, Function, Match, Option, Result, type Schema, String } from 'effect';

import type { SkillConventions } from '#src/features/skill/model/skill-dialect.ts';
import { type Diagnostic, failure, isFailure } from '#src/shared/model/diagnostic.ts';
import { type FrontMatter, type FrontMatterSite, requireFrontMatter, requireOptionalFrontMatter } from '#src/shared/model/front-matter.ts';
import { fieldOf, matching, readText, type TextRule } from '#src/shared/model/text-field.ts';

/**
 * Where a skill's `SKILL.md` is, the folder that names the skill and how firmly the host holds it to the conventions.
 */
export interface SkillScope {
  readonly conventions: SkillConventions;
  readonly file: string;
  readonly folder: string;
}

/**
 * What a `SKILL.md` declares: its problems, and the skill's name when the host can load it under one.
 */
export interface FrontMatterCheck {
  readonly diagnostics: readonly Diagnostic[];
  readonly name: Option.Option<string>;
}

/**
 * A skill name: lowercase letters and digits in words joined by single hyphens.
 */
const SKILL_NAME = /^[a-z\d]+(?:-[a-z\d]+)*$/u;

/**
 * The most characters of a skill's name.
 */
const MAX_NAME_LENGTH = 64;

/**
 * The most characters of a skill's description.
 */
const MAX_DESCRIPTION_LENGTH = 1024;

/**
 * The site of a `SKILL.md`'s front matter, whose problems carry the `skill` prefix.
 */
const siteOf = (scope: SkillScope): FrontMatterSite => {
  return {
    code: 'skill',
    file: scope.file,
  };
};

/**
 * A finding of the conventions as the host weighs it: an error where it enforces them, a warning where it loads the
 * skill anyway.
 */
const weighed = (conventions: SkillConventions) => {
  return (diagnostic: Diagnostic): Diagnostic => {
    return Match.value(conventions).pipe(
      Match.when('enforced', Function.constant(diagnostic)),
      Match.when('advised', () => {
        const downgraded: Diagnostic = {
          ...diagnostic,
          severity: 'warning',
        };

        return downgraded;
      }),
      Match.exhaustive,
    );
  };
};

/**
 * The rule of a front matter text field.
 */
const fieldRule = (file: string, field: string, maxLength: number): TextRule => {
  return {
    absent: 'missing',
    code: `skill_${field}`,
    file,
    label: field,
    lines: 'many',
    maxLength,
  };
};

/**
 * The problem of a valid name that is not the folder's: the host names a skill by its folder.
 */
const folderDiagnostics = (scope: SkillScope, name: Option.Option<string>): readonly Diagnostic[] => {
  if (Option.isNone(name) || name.value === scope.folder) {
    return [];
  }

  return [failure('skill_name_folder_mismatch', scope.file, `name must be the skill's folder name ${scope.folder}, not ${name.value}`)];
};

/**
 * The problem of a `SKILL.md` without instructions after its front matter.
 */
const bodyDiagnostics = (file: string, body: string): readonly Diagnostic[] => {
  if (String.isNonEmpty(String.trim(body))) {
    return [];
  }

  return [failure('skill_body_empty', file, 'SKILL.md must hold instructions after its front matter')];
};

/**
 * Reads the `name` field: absent is reported where the host enforces the conventions, and only then.
 */
const readName = (scope: SkillScope, fields: Schema.JsonObject) => {
  const value = fieldOf(fields, 'name');

  if (Option.isNone(value) && scope.conventions === 'advised') {
    return {
      diagnostics: [],
      value: Option.none<string>(),
    };
  }

  return readText(
    {
      ...fieldRule(scope.file, 'name', MAX_NAME_LENGTH),
      lines: 'one',
    },
    value,
    matching(SKILL_NAME, 'format', 'must be lowercase letters and digits joined by single hyphens'),
  );
};

/**
 * The name the host loads the skill under: the declared one, or where it loads skills anyway and the name is absent or
 * invalid, the folder's.
 */
const loadedName = (scope: SkillScope, declared: Option.Option<string>, diagnostics: readonly Diagnostic[]): Option.Option<string> => {
  return Match.value(scope.conventions).pipe(
    Match.when('advised', () => {
      return Option.orElseSome(declared, () => {
        return scope.folder;
      });
    }),
    Match.when('enforced', () => {
      if (Array.some(diagnostics, isFailure)) {
        return Option.none<string>();
      }

      return declared;
    }),
    Match.exhaustive,
  );
};

/**
 * Checks a front matter mapping and the instructions after it.
 */
const fieldsCheck = (scope: SkillScope, frontMatter: FrontMatter): FrontMatterCheck => {
  const name = readName(scope, frontMatter.fields);
  const description = readText(fieldRule(scope.file, 'description', MAX_DESCRIPTION_LENGTH), fieldOf(frontMatter.fields, 'description'));
  const diagnostics = Array.map([...name.diagnostics, ...folderDiagnostics(scope, name.value), ...description.diagnostics, ...bodyDiagnostics(scope.file, frontMatter.body)], weighed(scope.conventions));

  return {
    diagnostics,
    name: loadedName(scope, name.value, diagnostics),
  };
};

/**
 * Reads the front matter as the host does: required where it enforces the conventions, optional with a warning where
 * it does not.
 */
const readFrontMatter = (scope: SkillScope, text: string) => {
  return Match.value(scope.conventions).pipe(
    Match.when('enforced', () => {
      return Result.map(requireFrontMatter(siteOf(scope), text), (frontMatter) => {
        return {
          diagnostics: Array.empty<Diagnostic>(),
          frontMatter,
        };
      });
    }),
    Match.when('advised', () => {
      return requireOptionalFrontMatter(siteOf(scope), text);
    }),
    Match.exhaustive,
  );
};

/**
 * Checks the text of a `SKILL.md`: its front matter, the name and description it declares, and its instructions.
 */
export const checkFrontMatter = (scope: SkillScope, text: string): FrontMatterCheck => {
  return Result.match(readFrontMatter(scope, text), {
    onFailure: (diagnostic) => {
      return {
        diagnostics: [diagnostic],
        name: Option.none(),
      };
    },
    onSuccess: (read) => {
      const check = fieldsCheck(scope, read.frontMatter);

      return {
        ...check,
        diagnostics: [...read.diagnostics, ...check.diagnostics],
      };
    },
  });
};
