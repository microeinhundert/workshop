import { Array, ByteSize, Match, Number, Option, pipe, Result, type Schema, String } from 'effect';

import { stringOf } from '#src/features/claude/model/claude-json.ts';
import { MANIFEST_FILE } from '#src/features/claude/model/claude-manifest.ts';
import { fileAt, type FileEntry, type PluginSnapshot, textAt } from '#src/features/plugin/model/plugin-snapshot.ts';
import { type Diagnostic, failure, warning } from '#src/shared/model/diagnostic.ts';
import type { ImageFormat } from '#src/shared/model/image-info.ts';
import { resolvePath } from '#src/shared/model/package-path.ts';
import { requireRasterImage } from '#src/shared/model/raster-image.ts';
import { fieldOf } from '#src/shared/model/text-field.ts';

/**
 * The fewest words of a README the directory accepts.
 */
const MIN_README_WORDS = 40;

/**
 * The names a license file goes by.
 */
const LICENSE_FILES: readonly string[] = ['LICENSE', 'LICENSE.md', 'LICENSE.txt', 'LICENCE', 'LICENCE.md', 'LICENCE.txt'];

/**
 * Where the directory looks for an icon when the manifest names none.
 */
const ICON_FILES: readonly string[] = ['.claude-plugin/icon.png', '.claude-plugin/icon.jpg', '.claude-plugin/icon.jpeg', 'assets/icon.png', 'assets/icon.jpg', 'assets/icon.jpeg'];

/**
 * The sides, in pixels, an icon may have.
 */
const ICON_SIDES = {
  max: 2048,
  min: 512,
};

/**
 * The largest icon file the directory accepts.
 */
const MAX_ICON_SIZE = ByteSize.mebibytes(2);

/**
 * What a plugin gives the directory beyond its manifest: whether it sends data to a remote server or URL.
 */
export interface SubmissionScope {
  readonly json: Schema.JsonObject;
  readonly remote: boolean;
  readonly snapshot: PluginSnapshot;
}

/**
 * The error of a README the directory refuses: missing, or too short to say what the plugin does.
 */
const readmeDiagnostics = (snapshot: PluginSnapshot): readonly Diagnostic[] => {
  return Option.match(textAt(snapshot, 'README.md'), {
    onNone: () => {
      return [failure('readme_missing', 'README.md', `the plugin has no README.md: add one of at least ${MIN_README_WORDS} words saying what the plugin does, how to use it and the setup it needs`)];
    },
    onSome: (text) => {
      const words = pipe(text, String.trim, String.split(/\s+/u), Array.filter(String.isNonEmpty)).length;

      if (words >= MIN_README_WORDS) {
        return [];
      }

      return [failure('readme_too_short', 'README.md', `must hold at least ${MIN_README_WORDS} words, not ${words}`)];
    },
  });
};

/**
 * The error of a plugin with neither a license file nor a `license` field.
 */
const licenseDiagnostics = (snapshot: PluginSnapshot, json: Schema.JsonObject): readonly Diagnostic[] => {
  const declared = pipe(fieldOf(json, 'license'), Option.flatMap(stringOf), Option.exists(String.isNonEmpty));

  const filed = Array.some(LICENSE_FILES, (name) => {
    return Option.isSome(fileAt(snapshot, name));
  });

  if (declared || filed) {
    return [];
  }

  return [failure('license_missing', 'LICENSE', 'the plugin has no LICENSE file and plugin.json has no license: add one of them')];
};

/**
 * The format an icon's extension promises, none for one the directory does not take.
 */
const iconFormat = (path: string): Option.Option<ImageFormat> => {
  return Match.value(pipe(path, String.split('.'), Array.lastNonEmpty, String.toLowerCase)).pipe(
    Match.whenOr('jpg', 'jpeg', () => {
      return Option.some<ImageFormat>('jpeg');
    }),
    Match.when('png', () => {
      return Option.some<ImageFormat>('png');
    }),
    Match.orElse(() => {
      return Option.none<ImageFormat>();
    }),
  );
};

/**
 * The warnings of an icon the directory cannot show: it must be a square PNG or JPEG of 512 to 2048 pixels and at most
 * 2 MB.
 */
const iconFileDiagnostics = (icon: FileEntry): readonly Diagnostic[] => {
  const format = iconFormat(icon.path);

  if (Option.isNone(format)) {
    return [warning('icon_format_unsupported', icon.path, 'the icon must be a PNG or JPEG file')];
  }

  const size = ByteSize.bytes(icon.bytes.length);

  if (ByteSize.isGreaterThan(size, MAX_ICON_SIZE)) {
    return [warning('icon_too_large', icon.path, `the icon must be at most ${ByteSize.format(MAX_ICON_SIZE)}, not ${ByteSize.format(size)}`)];
  }

  return Result.match(requireRasterImage(icon.bytes, format.value), {
    onFailure: (problem) => {
      return [warning(`icon_${problem.code}`, icon.path, problem.message)];
    },
    onSuccess: ({ height, width }) => {
      if (width !== height) {
        return [warning('icon_raster_image_not_square', icon.path, `the icon must be square, not ${width}x${height}`)];
      }

      if (
        !Number.between(width, {
          maximum: ICON_SIDES.max,
          minimum: ICON_SIDES.min,
        })
      ) {
        return [warning('icon_size_out_of_range', icon.path, `the icon's sides must be ${ICON_SIDES.min} to ${ICON_SIDES.max} pixels, not ${width}`)];
      }

      return [];
    },
  });
};

/**
 * The icon the directory shows: the file the manifest's `icon` names, else the first of the usual places.
 */
const requireIcon = (snapshot: PluginSnapshot, json: Schema.JsonObject): Result.Result<Option.Option<FileEntry>, Diagnostic> => {
  const declared = pipe(fieldOf(json, 'icon'), Option.flatMap(stringOf));

  if (Option.isSome(declared)) {
    return pipe(
      resolvePath('', declared.value),
      Option.flatMap((path) => {
        return fileAt(snapshot, path);
      }),
      Option.map(Option.some),
      Result.fromOption(() => {
        return warning('icon_not_found', MANIFEST_FILE, `icon names a file the plugin does not hold: ${declared.value}`);
      }),
    );
  }

  return Result.succeed(
    Array.findFirst(ICON_FILES, (path) => {
      return fileAt(snapshot, path);
    }),
  );
};

/**
 * The warnings of the directory's icon: missing, or one it cannot show.
 */
const iconDiagnostics = (snapshot: PluginSnapshot, json: Schema.JsonObject): readonly Diagnostic[] => {
  return Result.match(requireIcon(snapshot, json), {
    onFailure: (diagnostic) => {
      return [diagnostic];
    },
    onSuccess: Option.match({
      onNone: () => {
        return [warning('icon_missing', MANIFEST_FILE, 'the plugin has no icon: set icon in plugin.json or add .claude-plugin/icon.png, a square PNG or JPEG of 512 to 2048 pixels')];
      },
      onSome: iconFileDiagnostics,
    }),
  });
};

/**
 * The warning of a plugin that sends data to a remote server or URL without a privacy policy.
 */
const privacyDiagnostics = (scope: SubmissionScope): readonly Diagnostic[] => {
  if (!scope.remote || pipe(fieldOf(scope.json, 'privacyPolicyUrl'), Option.flatMap(stringOf), Option.isSome)) {
    return [];
  }

  return [warning('privacy_url_missing', MANIFEST_FILE, 'the plugin talks to a remote MCP server or HTTP hook, so the directory asks for a privacyPolicyUrl')];
};

/**
 * The directory's rules for a submission beyond the manifest: a README, a license, an icon and a privacy policy for a
 * plugin that sends data away.
 */
export const submissionDiagnostics = (scope: SubmissionScope): readonly Diagnostic[] => {
  return [...readmeDiagnostics(scope.snapshot), ...licenseDiagnostics(scope.snapshot, scope.json), ...iconDiagnostics(scope.snapshot, scope.json), ...privacyDiagnostics(scope)];
};
