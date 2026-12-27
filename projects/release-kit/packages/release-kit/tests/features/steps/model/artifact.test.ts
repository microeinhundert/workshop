import { assert, describe, it } from '@effect/vitest';
import { Result } from 'effect';

import { type BuiltArtifact, requireBuiltArtifact } from '#src/features/steps/model/artifact.ts';
import { RELEASED_COMMIT } from '#tests/helpers/fake-world.ts';

/**
 * The release every case asks an artifact for: `@acme/widgets` 1.3.0 at the released commit.
 */
const RELEASE = {
  commit: RELEASED_COMMIT,
  version: '1.3.0',
  workspace: '@acme/widgets',
};

/**
 * The site a build made of the release, from the given commit.
 */
const siteBuiltFrom = (commit: string): BuiltArtifact => {
  return {
    commit,
    kind: 'pages',
    site: {
      file: 'site.tar.gz',
    },
    version: RELEASE.version,
    workspace: RELEASE.workspace,
  };
};

/**
 * A row of the table: the artifacts a job downloaded, the kind it asks for, and the failure it ends with.
 */
interface RefusedRow {
  readonly artifacts: readonly BuiltArtifact[];
  readonly fix: string;
  readonly kind: Exclude<BuiltArtifact['kind'], 'files'>;
  readonly message: string;
  readonly tag: 'ArtifactMismatch' | 'ArtifactMissing';
  readonly title: string;
}

describe('Built artifact', () => {
  it('is the artifact of the kind built of the release from the commit the run releases', () => {
    const site = siteBuiltFrom(RELEASED_COMMIT);

    assert.deepStrictEqual(Result.getOrThrow(requireBuiltArtifact([site], 'pages', RELEASE)), site);
  });

  it.each<RefusedRow>([
    {
      artifacts: [],
      fix: "Where this job's 'Download the artifacts' step failed, rerun the failed jobs; otherwise rerun the whole workflow, so that its build job builds the release this job plans.",
      kind: 'npm',
      message: `The build job made no artifact of @acme/widgets 1.3.0 from commit ${RELEASED_COMMIT}, or this job could not download it.`,
      tag: 'ArtifactMissing',
      title: 'names a failed download beside a build that made nothing where a job finds no npm artifact of its release',
    },
    {
      artifacts: [siteBuiltFrom(RELEASED_COMMIT)],
      fix: "Where this job's 'Download the artifacts' step failed, rerun the failed jobs; otherwise rerun the whole workflow, so that its build job builds the release this job plans.",
      kind: 'npm',
      message: `The build job made no artifact of @acme/widgets 1.3.0 from commit ${RELEASED_COMMIT}, or this job could not download it.`,
      tag: 'ArtifactMissing',
      title: 'finds no npm artifact in a site built of the same version',
    },
    {
      artifacts: [],
      fix: "Where this job's 'Download the artifacts' step failed, rerun the failed jobs; otherwise rerun the whole workflow, so that its build job builds the site this job plans.",
      kind: 'pages',
      message: `The build job made no site of @acme/widgets 1.3.0 from commit ${RELEASED_COMMIT}, or this job could not download it.`,
      tag: 'ArtifactMissing',
      title: 'names the site where a job finds no site of its release',
    },
    {
      artifacts: [siteBuiltFrom('0000000')],
      fix: 'Rerun the whole workflow, so that its build job builds the site from the commit the run releases.',
      kind: 'pages',
      message: `The site of @acme/widgets 1.3.0 was built from commit 0000000, but the run releases commit ${RELEASED_COMMIT}.`,
      tag: 'ArtifactMismatch',
      title: 'refuses a site built from another commit than the one the run releases',
    },
  ])('$title', ({ artifacts, fix, kind, message, tag }) => {
    const failure = Result.flip(requireBuiltArtifact(artifacts, kind, RELEASE)).pipe(Result.getOrThrow);

    assert.strictEqual(failure._tag, tag);
    assert.strictEqual(failure.message, message);
    assert.strictEqual(failure.fix, fix);
  });
});
