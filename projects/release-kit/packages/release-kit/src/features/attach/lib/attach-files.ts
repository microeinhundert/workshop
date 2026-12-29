import { Array, Console, Effect, Function, Result } from 'effect';

import type { VersionReference } from '#src/features/approval/model/version-reference.ts';
import { checkedOutVersion, type CheckedOutVersion, releasedVersion } from '#src/features/attach/lib/checked-out-version.ts';
import { uploadFile } from '#src/features/attach/lib/file-upload.ts';
import { finishVersion } from '#src/features/attach/lib/publication-start.ts';
import { readyFiles } from '#src/features/attach/lib/ready-files.ts';
import { releasedCheckout, unchangedCheckout } from '#src/features/attach/lib/released-checkout.ts';
import { AttachRefused } from '#src/features/attach/model/attach-failures.ts';
import { keptLine, missingWords, shortCommit } from '#src/features/attach/model/attach-report.ts';
import { requireAttachable, requireChosen } from '#src/features/attach/model/attachable-release.ts';
import { withVersion } from '#src/features/config/model/release-files.ts';
import type { ObservedFilesVersion } from '#src/features/observe/model/observed-state.ts';
import { GitHub } from '#src/shared/api/github.ts';
import { type GitHubRelease, wholeAsset } from '#src/shared/model/github-records.ts';

/**
 * What `attach` is asked for: the configuration, the names `--file`
 * chose, none for every file a person attaches, and the version.
 */
interface AttachRequest {
  readonly config: string;
  readonly files: readonly string[];
  readonly reference: VersionReference;
}

/**
 * How the named files are declared in the checkout, which says what each is made of. A version's files are those it was
 * released with, so a name the checkout's configuration lacks is refused.
 */
const declaredAs = Effect.fnUntraced(function* ({ target, version, workspace }: CheckedOutVersion, names: readonly string[]) {
  return yield* Effect.forEach(
    names,
    (name) => {
      const declared = Array.findFirst(target.files, (file) => {
        return withVersion(file.name, version) === name;
      });

      return Effect.fromOption(declared, () => {
        return AttachRefused.make({
          fix: 'Release a new version, whose files are those the configuration names.',
          message: `${workspace.name} ${version} was released with ${name}, which its files target no longer names here, so release-kit cannot tell what it is made of.`,
        });
      });
    },
    {
      concurrency: 1,
    },
  );
});

/**
 * The files to attach, by their names, and the draft they are attached to.
 */
interface ChosenFiles {
  readonly names: readonly string[];
  readonly release: GitHubRelease;
}

/**
 * Says which version is attached to and what it lacks, then each chosen file
 * its draft has already. Answers with the names of the chosen files it lacks.
 */
const lackingFiles = Effect.fnUntraced(function* ({ names, release }: ChosenFiles, { files }: ObservedFilesVersion, commit: string) {
  const gitHub = yield* GitHub;
  const repository = yield* gitHub.repository;

  const [kept, lacking] = Array.partition(names, (name) => {
    return Result.fromOption(wholeAsset(release, name), Function.constant(name));
  });

  yield* Console.log(`${repository}, ${release.tag} at ${shortCommit(commit)}, draft; ${missingWords(files)}.`);

  yield* Effect.forEach(
    kept,
    (asset) => {
      return Console.log(keptLine(asset));
    },
    {
      concurrency: 1,
      discard: true,
    },
  );

  return lacking;
});

/**
 * Attaches the chosen files the draft of a version lacks. The checkout must be on the released commit; only where a
 * file is to be built from it must it be unchanged too. Every file is ready before the first one is uploaded.
 */
const attachLacking = Effect.fn('attachLacking')(function* (checkedOut: CheckedOutVersion, observed: ObservedFilesVersion, chosen: ChosenFiles) {
  const tree = yield* releasedCheckout(checkedOut, observed);
  const lacking = yield* lackingFiles(chosen, observed, tree.commit);

  if (Array.isReadonlyArrayEmpty(lacking)) {
    return;
  }

  const files = yield* declaredAs(checkedOut, lacking);

  yield* unchangedCheckout(checkedOut, tree);

  const ready = yield* readyFiles({
    checkedOut,
    committedAt: tree.committedAt,
    files,
  });

  yield* Effect.forEach(
    ready,
    (file) => {
      return uploadFile(checkedOut, file);
    },
    {
      concurrency: 1,
      discard: true,
    },
  );
}, Effect.scoped);

/**
 * `attach`: attaches the files of a version that a person builds to its draft GitHub Release, from a
 * checkout of the released commit, and has the release workflow publish the version once it has every
 * file ({@link finishVersion}). Everything that can be checked is checked before the first upload,
 * and a file that is there already is kept, so the command is run again after whatever cut it off.
 */
export const attachFiles = Effect.fn('attachFiles')(function* ({ config, files, reference }: AttachRequest) {
  const checkedOut = yield* checkedOutVersion(config, reference);
  const observed = yield* releasedVersion(checkedOut);
  const names = yield* Effect.fromResult(requireChosen(`${reference.workspace} ${reference.version}`, observed.files, files));
  const release = yield* Effect.fromResult(requireAttachable(reference.workspace, observed, names));

  if (release.draft) {
    yield* attachLacking(checkedOut, observed, {
      names,
      release,
    });
  }

  yield* finishVersion(checkedOut, names);
});
