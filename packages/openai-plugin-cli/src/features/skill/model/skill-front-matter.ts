import { Array, Function, Option, pipe, Result, type Schema, String } from 'effect';

import { type Diagnostic, failure } from '#src/shared/model/diagnostic.ts';
import { requireYaml } from '#src/shared/model/encoded-text.ts';
import { requireObject } from '#src/shared/model/json-shape.ts';
import { fieldOf, matching, readText, type TextRule } from '#src/shared/model/text-field.ts';

/**
 * A `SKILL.md` split at its front matter: the YAML between the `---` lines and the instructions after them.
 */
interface SkillParts {
  readonly body: string;
  readonly yaml: string;
}

/**
 * Where a skill's `SKILL.md` is and the folder that names the skill.
 */
export interface SkillScope {
  readonly file: string;
  readonly folder: string;
}

/**
 * What a `SKILL.md` declares: its problems, and its name when that is valid.
 */
export interface FrontMatterCheck {
  readonly diagnostics: readonly Diagnostic[];
  readonly name: Option.Option<string>;
}

/**
 * The opening `---` line of the front matter.
 */
const OPENING = /^---[ \t]*\r?\n/u;

/**
 * The front matter's lines up to the closing `---` line, and the instructions after it.
 */
const CLOSED = /^((?:[^\n]*\n)*?)---[ \t]*(?:\r?\n|$)([\s\S]*)$/u;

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
 * Requires a `SKILL.md` to open with front matter between `---` lines, and splits it there.
 */
const requireParts = (file: string, text: string): Result.Result<SkillParts, Diagnostic> => {
  if (!OPENING.test(text)) {
    return Result.fail(failure('skill_frontmatter_missing', file, 'SKILL.md must start with YAML front matter between --- lines'));
  }

  const parts = pipe(text, String.replace(OPENING, ''), String.match(CLOSED));

  return Result.fromOption(
    Option.map(parts, (match) => {
      return {
        body: Option.getOrElse(Array.get(match, 2), Function.constant(String.empty)),
        yaml: Option.getOrElse(Array.get(match, 1), Function.constant(String.empty)),
      };
    }),
    () => {
      return failure('skill_frontmatter_unclosed', file, 'SKILL.md front matter must end with a --- line');
    },
  );
};

/**
 * Requires the front matter to be a YAML mapping.
 */
const requireMapping = (file: string, yaml: string): Result.Result<Schema.JsonObject, Diagnostic> => {
  return pipe(
    requireYaml(yaml),
    Result.mapError((message) => {
      return failure('skill_frontmatter_yaml_malformed', file, `SKILL.md front matter must be valid YAML: ${message}`);
    }),
    Result.flatMap((yamlValue) => {
      return requireObject(yamlValue, failure('skill_frontmatter_wrong_type', file, 'SKILL.md front matter must be a YAML mapping'));
    }),
  );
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
 * The problems of a valid name that is not the folder's: the host names a skill by its folder.
 */
const folderDiagnostics = (scope: SkillScope, name: Option.Option<string>): readonly Diagnostic[] => {
  if (Option.isNone(name) || name.value === scope.folder) {
    return [];
  }

  return [failure('skill_name_folder_mismatch', scope.file, `name must be the skill's folder name ${scope.folder}, not ${name.value}`)];
};

/**
 * The problems of the instructions after the front matter.
 */
const bodyDiagnostics = (file: string, body: string): readonly Diagnostic[] => {
  if (String.isNonEmpty(String.trim(body))) {
    return [];
  }

  return [failure('skill_body_empty', file, 'SKILL.md must hold instructions after its front matter')];
};

/**
 * Checks a front matter mapping and the instructions after it.
 */
const fieldsCheck = (scope: SkillScope, json: Schema.JsonObject, body: string): FrontMatterCheck => {
  const name = readText(
    {
      ...fieldRule(scope.file, 'name', MAX_NAME_LENGTH),
      lines: 'one',
    },
    fieldOf(json, 'name'),
    matching(SKILL_NAME, 'format', 'must be lowercase letters and digits joined by single hyphens'),
  );

  const description = readText(fieldRule(scope.file, 'description', MAX_DESCRIPTION_LENGTH), fieldOf(json, 'description'));

  return {
    diagnostics: [...name.diagnostics, ...folderDiagnostics(scope, name.value), ...description.diagnostics, ...bodyDiagnostics(scope.file, body)],
    name: name.value,
  };
};

/**
 * Checks the text of a `SKILL.md`: its front matter, the name and description it declares, and its instructions.
 */
export const checkFrontMatter = (scope: SkillScope, text: string): FrontMatterCheck => {
  const parts = requireParts(scope.file, text);

  const check = Result.flatMap(parts, (split) => {
    return Result.map(requireMapping(scope.file, split.yaml), (json) => {
      return fieldsCheck(scope, json, split.body);
    });
  });

  return Result.getOrElse(check, (diagnostic) => {
    return {
      diagnostics: [diagnostic],
      name: Option.none(),
    };
  });
};
