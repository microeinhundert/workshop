import { Array, Function, Option, pipe, Result, type Schema, String } from 'effect';

import { type Diagnostic, failure, warning } from '#src/shared/model/diagnostic.ts';
import { requireYaml } from '#src/shared/model/encoded-text.ts';
import { requireObject } from '#src/shared/model/json-shape.ts';

/**
 * A Markdown file split at its front matter: the fields of the YAML mapping between the `---` lines and the text after
 * them.
 */
export interface FrontMatter {
  readonly body: string;
  readonly fields: Schema.JsonObject;
}

/**
 * Where a Markdown file with front matter is, and the prefix of the codes its problems carry (`skill` gives
 * `skill_frontmatter_missing`).
 */
export interface FrontMatterSite {
  readonly code: string;
  readonly file: string;
}

/**
 * The opening `---` line of the front matter.
 */
const OPENING = /^---[ \t]*\r?\n/u;

/**
 * The front matter's lines up to the closing `---` line, and the text after it.
 */
const CLOSED = /^((?:[^\n]*\n)*?)---[ \t]*(?:\r?\n|$)([\s\S]*)$/u;

/**
 * Whether a Markdown text opens with a front matter line.
 */
const hasFrontMatter = (text: string) => {
  return OPENING.test(text);
};

/**
 * Requires the front matter to be a YAML mapping.
 */
const requireMapping = (site: FrontMatterSite, yaml: string): Result.Result<Schema.JsonObject, Diagnostic> => {
  return pipe(
    requireYaml(yaml),
    Result.mapError((message) => {
      return failure(`${site.code}_frontmatter_yaml_malformed`, site.file, `front matter must be valid YAML: ${message}`);
    }),
    Result.flatMap((value) => {
      return requireObject(value, failure(`${site.code}_frontmatter_wrong_type`, site.file, 'front matter must be a YAML mapping'));
    }),
  );
};

/**
 * Splits a text that opens with a front matter line at its closing line and reads the mapping between them.
 */
const requireSplitFrontMatter = (site: FrontMatterSite, text: string): Result.Result<FrontMatter, Diagnostic> => {
  const parts = pipe(text, String.replace(OPENING, ''), String.match(CLOSED));

  if (Option.isNone(parts)) {
    return Result.fail(failure(`${site.code}_frontmatter_unclosed`, site.file, 'front matter must end with a --- line'));
  }

  const yaml = Option.getOrElse(Array.get(parts.value, 1), Function.constant(String.empty));
  const body = Option.getOrElse(Array.get(parts.value, 2), Function.constant(String.empty));

  return Result.map(requireMapping(site, yaml), (fields) => {
    return {
      body,
      fields,
    };
  });
};

/**
 * Requires a Markdown file to open with front matter between `---` lines: its fields and the text after them, or the
 * first problem found.
 */
export const requireFrontMatter = (site: FrontMatterSite, text: string): Result.Result<FrontMatter, Diagnostic> => {
  if (!hasFrontMatter(text)) {
    return Result.fail(failure(`${site.code}_frontmatter_missing`, site.file, 'must start with YAML front matter between --- lines'));
  }

  return requireSplitFrontMatter(site, text);
};

/**
 * What reading optional front matter gives: the fields and text, and a warning when the file has none.
 */
export interface OptionalFrontMatter {
  readonly diagnostics: readonly Diagnostic[];
  readonly frontMatter: FrontMatter;
}

/**
 * Reads the front matter of a Markdown file that may go without it: a file without front matter has no fields, all of
 * its text is the body, and a warning says that it sets no metadata. Malformed front matter is still an error.
 */
export const requireOptionalFrontMatter = (site: FrontMatterSite, text: string): Result.Result<OptionalFrontMatter, Diagnostic> => {
  if (hasFrontMatter(text)) {
    return Result.map(requireSplitFrontMatter(site, text), (frontMatter) => {
      return {
        diagnostics: [],
        frontMatter,
      };
    });
  }

  return Result.succeed({
    diagnostics: [warning(`${site.code}_frontmatter_missing`, site.file, 'has no YAML front matter between --- lines, so it sets no description or other metadata')],
    frontMatter: {
      body: text,
      fields: {},
    },
  });
};
