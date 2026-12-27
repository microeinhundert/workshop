import { Option, pipe, Result, type Schema, String } from 'effect';

import { type Diagnostic, failure } from '#src/shared/model/diagnostic.ts';
import { resolvePath } from '#src/shared/model/package-path.ts';
import { requireString } from '#src/shared/model/text-field.ts';

/**
 * Where a declared asset path is read and how it is named: the file declaring it, the field's name in messages, the
 * package folder it is relative to ('' for the plugin root) and whether it must start with `./`.
 */
export interface AssetPathRule {
  readonly base: string;
  readonly file: string;
  readonly label: string;
  readonly rootPrefix: boolean;
}

/**
 * A control character anywhere in a path.
 */
const CONTROL_CHARACTER = /\p{Cc}/u;

/**
 * A path ChatGPT refuses outright: absolute, a drive, a home folder or a Windows separator.
 */
const UNSAFE_PATH = /^(?:\/|~|[A-Za-z]:)|\\/u;

/**
 * The diagnostic of a declared asset path that breaks a rule.
 */
const assetPathFailure = (rule: AssetPathRule, code: string, message: string) => {
  return failure(code, rule.file, `${rule.label} ${message}`);
};

/**
 * The first problem of a declared asset path's form, if any: outer whitespace, control characters, an absolute or
 * Windows path, or a missing `./` where the rule needs one.
 */
const assetPathFormFailure = (rule: AssetPathRule, value: string): Option.Option<Diagnostic> => {
  if (String.trim(value) !== value) {
    return Option.some(assetPathFailure(rule, 'declared_asset_path_has_outer_whitespace', 'must not start or end with whitespace'));
  }

  if (CONTROL_CHARACTER.test(value)) {
    return Option.some(assetPathFailure(rule, 'declared_asset_path_has_control_character', 'must not hold control characters'));
  }

  if (UNSAFE_PATH.test(value)) {
    return Option.some(assetPathFailure(rule, 'declared_asset_path_unsafe', 'must be a relative path with forward slashes'));
  }

  if (rule.rootPrefix && !pipe(value, String.startsWith('./'))) {
    return Option.some(assetPathFailure(rule, 'branding_asset_path_missing_root_prefix', 'must start with ./'));
  }

  return Option.none();
};

/**
 * Requires a declared asset path to be a relative path inside the plugin: the package path it names, or the first
 * problem found.
 */
export const requireAssetPath = (rule: AssetPathRule, value: Schema.Json): Result.Result<string, Diagnostic> => {
  return pipe(
    requireString(value, assetPathFailure(rule, 'declared_asset_path_wrong_type', 'must be a string')),
    Result.flatMap((text) => {
      if (String.isEmpty(text)) {
        return Result.fail(assetPathFailure(rule, 'declared_asset_path_empty', 'must not be empty'));
      }

      const form = assetPathFormFailure(rule, text);

      if (Option.isSome(form)) {
        return Result.fail(form.value);
      }

      return Result.fromOption(resolvePath(rule.base, text), () => {
        return assetPathFailure(rule, 'declared_asset_path_outside_package', 'must stay inside the plugin');
      });
    }),
  );
};
