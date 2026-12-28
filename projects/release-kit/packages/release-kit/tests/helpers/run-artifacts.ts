import { temporaryDirectory } from '@microeinhundert/test-kit';
import { Array, Effect, FileSystem, Option, pipe, Predicate, Record, Ref, Schema, String, Tuple } from 'effect';

import { readArtifacts } from '#src/features/steps/api/artifact-files.ts';
import { filledIn, type GroupValues, type PlanOutputs, shippedJob, type ShippedJobs, startsOnOutputs } from '#tests/helpers/shipped-jobs.ts';

/**
 * An artifact a job of a run uploaded: the folder that holds it, and the attempt of the run it was uploaded in.
 */
interface UploadedArtifact {
  readonly attempt: number;
  readonly folder: string;
}

/**
 * The artifacts of a run by their name, which an attempt keeps from the ones before it, as GitHub does.
 */
export type RunArtifacts = Ref.Ref<{ readonly [Name in string]: UploadedArtifact }>;

/**
 * An attempt of a run, as far as its jobs hand artifacts over in it.
 */
export interface HandingOver {
  readonly artifacts: RunArtifacts;
  readonly attempt: number;
  readonly jobs: ShippedJobs;
  readonly outputs: PlanOutputs;
}

/**
 * What a job's leg uploads: the folder it built into, by the key of its job and the values of its matrix entry.
 */
interface Upload {
  readonly folder: string;
  readonly key: string;
  readonly values: GroupValues;
}

/**
 * The steps of a shipped job that use an action, whatever version of it is pinned.
 */
const stepsUsing = Effect.fnUntraced(function* (jobs: ShippedJobs, key: string, action: string) {
  const { steps = [] } = yield* shippedJob(jobs, key);

  return Array.filter(steps, ({ uses = '' }) => {
    return String.startsWith(uses, `${action}@`);
  });
});

/**
 * What an upload step names its artifact.
 */
const decodeUpload = Schema.decodeUnknownEffect(
  Schema.Struct({
    name: Schema.String,
  }),
);

/**
 * What a download step asks for: one artifact by its name, or every one a pattern matches, merged into one folder.
 */
const DownloadSchema = Schema.Union([
  Schema.Struct({
    name: Schema.String,
  }),
  Schema.Struct({
    'merge-multiple': Schema.Literal(true),
    pattern: Schema.String,
  }),
]);

/**
 * Decodes the inputs of a download step.
 */
const decodeDownload = Schema.decodeUnknownEffect(DownloadSchema);

/**
 * Uploads the folder a job's leg built into, under the name the shipped job's upload step gives it. A second artifact
 * of a name in one attempt dies, as `actions/upload-artifact` refuses it; a later attempt's takes its place.
 */
export const uploadArtifact = Effect.fn('uploadArtifact')(function* ({ artifacts, attempt, jobs }: HandingOver, { folder, key, values }: Upload) {
  const steps = yield* stepsUsing(jobs, key, 'actions/upload-artifact');
  const step = yield* Effect.fromOption(Array.head(steps));
  const upload = yield* decodeUpload(step.with);
  const name = yield* filledIn('artifact name', upload.name, values);

  const isTaken = yield* Ref.modify(artifacts, (uploaded) => {
    const taken = Option.exists(Record.get(uploaded, name), (artifact) => {
      return artifact.attempt === attempt;
    });

    return Tuple.make(
      taken,
      Record.set(uploaded, name, {
        attempt,
        folder,
      }),
    );
  });

  if (isTaken) {
    return yield* Effect.die(`Two jobs of one attempt upload the artifact ${name}.`);
  }
}, Effect.orDie);

/**
 * Whether an artifact's name is the one a download step names, or starts as its pattern does up to the `*` it ends in.
 */
const isAskedFor = (asked: typeof DownloadSchema.Type, name: string) => {
  if (Predicate.hasProperty(asked, 'name')) {
    return asked.name === name;
  }

  return String.startsWith(name, String.replace(asked.pattern, /\*$/u, ''));
};

/**
 * The folders of the uploaded artifacts the download steps of a shipped job ask for, of the steps the plan job's
 * outputs let run. An artifact that is not there is left out, since those steps continue on an error.
 */
const foldersFor = Effect.fnUntraced(function* ({ artifacts, jobs, outputs }: HandingOver, key: string) {
  const steps = yield* stepsUsing(jobs, key, 'actions/download-artifact');
  const uploaded = yield* Ref.get(artifacts);

  const running = Array.filter(steps, (step) => {
    return startsOnOutputs(step.if ?? '', outputs);
  });

  const asked = yield* Effect.forEach(
    running,
    (step) => {
      return decodeDownload(step.with);
    },
    {
      concurrency: 1,
    },
  );

  return Array.flatMap(asked, (download) => {
    return pipe(
      uploaded,
      Record.filter((_artifact, name) => {
        return isAskedFor(download, name);
      }),
      Record.values,
    );
  });
});

/**
 * The artifacts a job reads: those it downloaded into one folder ({@link foldersFor}).
 */
export const downloadedArtifacts = Effect.fn('downloadedArtifacts')(function* (run: HandingOver, key: string) {
  const fileSystem = yield* FileSystem.FileSystem;
  const into = yield* temporaryDirectory({}).pipe(Effect.orDie);
  const found = yield* foldersFor(run, key).pipe(Effect.orDie);

  yield* Effect.forEach(
    found,
    ({ folder }) => {
      return fileSystem.copy(folder, into, {
        overwrite: true,
      });
    },
    {
      concurrency: 1,
      discard: true,
    },
  ).pipe(Effect.orDie);

  return yield* readArtifacts(into);
});
