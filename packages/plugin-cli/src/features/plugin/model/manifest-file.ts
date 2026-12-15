import { Option, Result, type Schema } from 'effect';

import { entryAt, type FileEntry, type PluginSnapshot } from '#src/features/plugin/model/plugin-snapshot.ts';
import { type Diagnostic, failure } from '#src/shared/model/diagnostic.ts';
import { isJsonObject, requireJson, utf8Text } from '#src/shared/model/encoded-text.ts';

/**
 * The codes a JSON manifest reports when it is no regular file, no UTF-8, no JSON or no object.
 */
export interface ManifestCodes {
  readonly malformed: string;
  readonly notFile: string;
  readonly notObject: string;
  readonly unreadable: string;
}

/**
 * Requires a manifest file to hold a JSON object: the object, or the first problem found.
 */
const requireJsonObject = (file: FileEntry, codes: ManifestCodes): Result.Result<Schema.JsonObject, Diagnostic> => {
  const text = utf8Text(file.bytes);

  if (Option.isNone(text)) {
    return Result.fail(failure(codes.unreadable, file.path, `${file.path} must be UTF-8 text`));
  }

  const json = requireJson(text.value);

  if (Result.isFailure(json)) {
    return Result.fail(failure(codes.malformed, file.path, `${file.path} is not valid JSON: ${json.failure}`));
  }

  if (!isJsonObject(json.success)) {
    return Result.fail(failure(codes.notObject, file.path, `${file.path} must hold a JSON object`));
  }

  return Result.succeed(json.success);
};

/**
 * Requires the manifest at a path, when the package has one, to be a regular file holding a JSON object: the object,
 * none when the package has no entry at the path, or the first problem found.
 */
export const requireManifest = (snapshot: PluginSnapshot, path: string, codes: ManifestCodes): Result.Result<Option.Option<Schema.JsonObject>, Diagnostic> => {
  const entry = entryAt(snapshot, path);

  if (Option.isNone(entry)) {
    return Result.succeed(Option.none());
  }

  if (entry.value.type !== 'file') {
    return Result.fail(failure(codes.notFile, path, `${path} must be a regular file, not a ${entry.value.type}`));
  }

  return Result.map(requireJsonObject(entry.value, codes), Option.some);
};
