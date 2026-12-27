import { Option, pipe, Result, type Schema } from 'effect';

import { type AssetPathRule, requireAssetPath } from '#src/features/chatgpt/model/asset-path.ts';
import { requireImage } from '#src/features/chatgpt/model/image-rules.ts';
import { entryAt, type FileEntry, type PluginSnapshot } from '#src/features/plugin/model/plugin-snapshot.ts';
import { type Diagnostic, failure } from '#src/shared/model/diagnostic.ts';
import type { ImageInfo } from '#src/shared/model/image-info.ts';

/**
 * Requires the entry a declared path names to be a regular file of the package.
 */
const requireDeclaredFile = (snapshot: PluginSnapshot, rule: AssetPathRule, path: string): Result.Result<FileEntry, Diagnostic> => {
  const entry = entryAt(snapshot, path);

  if (Option.isNone(entry)) {
    return Result.fail(failure('declared_asset_file_missing', rule.file, `${rule.label} names ${path}, which the plugin does not hold`));
  }

  if (entry.value.type !== 'file') {
    return Result.fail(failure('declared_asset_not_regular_file', rule.file, `${rule.label} names ${path}, which is not a regular file`));
  }

  return Result.succeed(entry.value);
};

/**
 * Requires a declared image path to name an image file of the package the host accepts: what the image holds, or the
 * first problem found. An image's own problem is reported on the image's path.
 */
export const requireDeclaredImage = (snapshot: PluginSnapshot, rule: AssetPathRule, value: Schema.Json): Result.Result<ImageInfo, Diagnostic> => {
  return pipe(
    requireAssetPath(rule, value),
    Result.flatMap((path) => {
      return requireDeclaredFile(snapshot, rule, path);
    }),
    Result.flatMap((file) => {
      return Result.mapError(requireImage(file.path, file.bytes), (problem) => {
        return failure(problem.code, file.path, `${rule.label} ${problem.message}`);
      });
    }),
  );
};
