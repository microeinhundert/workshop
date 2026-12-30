import { Array, Effect, FileSystem, Function, Option, Path, Record, Ref, Schema, Struct, Tuple } from 'effect';

import type { GitHubPort } from '#src/shared/api/github.ts';
import type { SiteBuild, SitePort } from '#src/shared/api/site.ts';
import { GitHubNotAsExpected, GitHubRequestFailed } from '#src/shared/model/github-failures.ts';
import type { AssetUpload, UploadProgress } from '#src/shared/model/github-records.ts';
import { type FakeWorld, readWorld, type World } from '#tests/helpers/fake-world.ts';

/**
 * A packed site as the fake `tar` writes it: each file's text by its path relative to the site's root.
 */
const SiteFilesSchema = Schema.fromJsonString(Schema.Record(Schema.String, Schema.String));

/**
 * The version a workspace's manifest has.
 */
const ManifestSchema = Schema.fromJsonString(
  Schema.Struct({
    version: Schema.String,
  }),
);

/**
 * The key of a release asset's contents in the world.
 */
const assetKey = (release: number, name: string) => {
  return `${release}/${name}`;
};

/**
 * Whether an entry of a folder is a file, not a folder.
 */
const isFile = (fileSystem: FileSystem.FileSystem, file: string) => {
  return fileSystem.stat(file).pipe(
    Effect.map((info) => {
      return info.type === 'File';
    }),
    Effect.orDie,
  );
};

/**
 * An entry of a folder with its file's text.
 */
const entryText = (fileSystem: FileSystem.FileSystem, file: string, entry: string) => {
  return fileSystem.readFileString(file).pipe(
    Effect.orDie,
    Effect.map((text) => {
      return Tuple.make(entry, text);
    }),
  );
};

/**
 * Each file under a folder, by its path relative to the folder, with its text.
 */
export const siteFiles = Effect.fn('siteFiles')(function* (folder: string) {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;

  const entries = yield* fileSystem
    .readDirectory(folder, {
      recursive: true,
    })
    .pipe(Effect.orDie);

  const files = yield* Effect.filter(
    entries,
    (entry) => {
      return isFile(fileSystem, path.join(folder, entry));
    },
    {
      concurrency: 1,
    },
  );

  const texts = yield* Effect.forEach(
    files,
    (entry) => {
      return entryText(fileSystem, path.join(folder, entry), entry);
    },
    {
      concurrency: 1,
    },
  );

  return Record.fromEntries(texts);
});

/**
 * The contents of a release's asset of a name as its upload read them, failing where the release has none.
 */
const assetContentsOf = Effect.fnUntraced(function* (world: FakeWorld, release: number, name: string) {
  const contents = yield* readWorld(world, Struct.get('assetContents'));
  const text = Record.get(contents, assetKey(release, name));

  if (Option.isNone(text)) {
    return yield* GitHubRequestFailed.make({
      fix: 'Attach the asset to the release, then rerun the job.',
      message: `GitHub Release ${release} has no asset ${name}.`,
      reason: GitHubNotAsExpected.make({}),
    });
  }

  return text.value;
});

/**
 * GitHub's Pages configuration and release asset downloads over the world: the address Pages serves the repository at,
 * and a download that finds the asset but writes no file ({@link writingAssetContents} writes it).
 */
export const fakePagesGitHub = (world: FakeWorld): Pick<GitHubPort, 'downloadAsset' | 'pagesUrl'> => {
  return {
    downloadAsset: (release, name) => {
      return Effect.asVoid(assetContentsOf(world, release, name));
    },
    pagesUrl: readWorld(world, Struct.get('pagesUrl')),
  };
};

/**
 * GitHub's `downloadAsset` that writes the asset's contents, as
 * its upload read them, to the file once the download found it.
 */
export const writingAssetContents = (world: FakeWorld, fileSystem: FileSystem.FileSystem, download: GitHubPort['downloadAsset']): GitHubPort['downloadAsset'] => {
  return Effect.fnUntraced(function* (release: number, name: string, file: string) {
    yield* download(release, name, file);
    const text = yield* assetContentsOf(world, release, name);

    yield* fileSystem.writeFileString(file, text).pipe(Effect.orDie);
  });
};

/**
 * GitHub's `uploadAsset` that keeps the uploaded file's text in the world's `assetContents` once GitHub took it, as
 * GitHub keeps the file, a run cut off right after the upload included; keeping it is no write of its own.
 */
export const keepingAssetContents = (world: FakeWorld, fileSystem: FileSystem.FileSystem, upload: GitHubPort['uploadAsset']): GitHubPort['uploadAsset'] => {
  return Effect.fnUntraced(function* (id: number, asset: AssetUpload, onProgress?: (progress: UploadProgress) => Effect.Effect<void>) {
    const text = yield* fileSystem.readFileString(asset.file).pipe(Effect.orDie);

    const keep = Ref.update(world.state, (state): World => {
      return Struct.assign(state, {
        assetContents: Record.set(state.assetContents, assetKey(id, asset.name), text),
      });
    });

    const uploaded = yield* Effect.onInterrupt(upload(id, asset, onProgress), Function.constant(keep));
    yield* keep;

    return uploaded;
  });
};

/**
 * The fake build of a site: an `index.html` in its output folder naming the workspace, the version its manifest (beside
 * the output folder) has, the commit the world is on and the base path, the build recorded in the world's `siteBuilds`.
 */
const fakeBuild = (world: FakeWorld, fileSystem: FileSystem.FileSystem, path: Path.Path) => {
  return Effect.fnUntraced(function* (site: SiteBuild) {
    const manifest = yield* fileSystem.readFileString(path.join(path.dirname(site.output), 'package.json')).pipe(Effect.orDie);
    const { version } = yield* Schema.decodeEffect(ManifestSchema)(manifest).pipe(Effect.orDie);
    const { commit } = yield* Ref.get(world.state);

    yield* fileSystem
      .makeDirectory(site.output, {
        recursive: true,
      })
      .pipe(Effect.orDie);

    yield* fileSystem.writeFileString(path.join(site.output, 'index.html'), `${site.workspace} ${version} from ${commit} under ${site.basePath}`).pipe(Effect.orDie);

    yield* Ref.update(world.state, (state): World => {
      return Struct.assign(state, {
        siteBuilds: Array.append(state.siteBuilds, `${site.workspace}@${version} by the ${site.builder.kind} ${site.builder.name} under ${site.basePath}`),
      });
    });
  });
};

/**
 * The fake `tar --create`: a folder's files written into the file as JSON.
 */
const fakeArchive = (fileSystem: FileSystem.FileSystem, path: Path.Path) => {
  return Effect.fnUntraced(function* (folder: string, file: string) {
    const files = yield* siteFiles(folder).pipe(Effect.provideService(FileSystem.FileSystem, fileSystem), Effect.provideService(Path.Path, path));
    const text = yield* Schema.encodeEffect(SiteFilesSchema)(files).pipe(Effect.orDie);

    yield* fileSystem.writeFileString(file, text).pipe(Effect.orDie);
  });
};

/**
 * The fake `tar --extract`: the files a fake archive holds written back into a folder.
 */
const fakeExtract = (fileSystem: FileSystem.FileSystem, path: Path.Path) => {
  return Effect.fnUntraced(function* (file: string, folder: string) {
    const text = yield* fileSystem.readFileString(file).pipe(Effect.orDie);
    const files = yield* Schema.decodeEffect(SiteFilesSchema)(text).pipe(Effect.orDie);

    yield* Effect.forEach(
      Record.toEntries(files),
      ([name, contents]) => {
        const target = path.join(folder, name);

        return fileSystem
          .makeDirectory(path.dirname(target), {
            recursive: true,
          })
          .pipe(Effect.andThen(fileSystem.writeFileString(target, contents)), Effect.orDie);
      },
      {
        concurrency: 1,
        discard: true,
      },
    );
  });
};

/**
 * A Pages site's build and `tar` over the world and the job's files
 * ({@link fakeBuild}, {@link fakeArchive}, {@link fakeExtract}).
 */
export const fakeSite = (world: FakeWorld, fileSystem: FileSystem.FileSystem, path: Path.Path): SitePort => {
  return {
    archive: fakeArchive(fileSystem, path),
    build: fakeBuild(world, fileSystem, path),
    extract: fakeExtract(fileSystem, path),
  };
};
