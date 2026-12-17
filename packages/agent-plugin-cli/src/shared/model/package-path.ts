import { Array, Match, Option, pipe, Result, type Schema, String } from 'effect';

import { type Diagnostic, failure } from '#src/shared/model/diagnostic.ts';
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
 * A path the host refuses outright: absolute, a drive, a home folder or a Windows separator.
 */
const UNSAFE_PATH = /^(?:\/|~|[A-Za-z]:)|\\/u;

/**
 * The segments kept after one more segment: `.` and empty segments are dropped and `..` climbs, or none when it climbs
 * above the start.
 */
const keepSegment = (path: readonly string[], segment: string): Option.Option<readonly string[]> => {
  return Match.value(segment).pipe(
    Match.when('..', () => {
      return pipe(Option.liftPredicate(path, Array.isReadonlyArrayNonEmpty), Option.map(Array.initNonEmpty));
    }),
    Match.whenOr('.', '', () => {
      return Option.some(path);
    }),
    Match.orElse(() => {
      return Option.some(Array.append(path, segment));
    }),
  );
};

/**
 * The package path a relative path names from a package folder ('' for the root), or none when it leaves the package.
 */
export const resolvePath = (base: string, relative: string): Option.Option<string> => {
  const segments = [...String.split(base, '/'), ...String.split(relative, '/')];

  return pipe(
    Array.reduce(segments, Option.some<readonly string[]>([]), (kept, segment) => {
      return Option.flatMap(kept, (path) => {
        return keepSegment(path, segment);
      });
    }),
    Option.map(Array.join('/')),
  );
};

/**
 * The folder of a package path, '' for a file at the root.
 */
export const folderOf = (path: string) => {
  return pipe(path, String.split('/'), Array.dropRight(1), Array.join('/'));
};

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
