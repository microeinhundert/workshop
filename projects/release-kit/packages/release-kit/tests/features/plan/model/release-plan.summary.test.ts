import { assert, describe, it } from '@effect/vitest';
import { unindent } from '@microeinhundert/effect-kit';
import { Effect, Struct } from 'effect';

import { planSummary } from '#src/features/plan/model/plan-summary.ts';
import { emptyPlan } from '#src/features/plan/model/release-plan.ts';
import { FILE_RELEASE, publicationOf } from '#tests/helpers/observed-files.ts';
import { planOf, STAGING, WAITING } from '#tests/helpers/observed-widgets.ts';
import { waitingArchive } from '#tests/helpers/person-files.ts';
import { decodedConfig, VALID_CONFIG } from '#tests/helpers/release-config-files.ts';

describe('Release plan summary', () => {
  it.effect('plans nothing for a Project before anything is observed', () => {
    return Effect.gen(function* () {
      const decoded = yield* decodedConfig(VALID_CONFIG);

      assert.deepStrictEqual(emptyPlan(decoded), planOf());
    });
  });

  it('summarizes a plan with no release as nothing to release, named after the Project', () => {
    assert.strictEqual(planSummary('release.config.ts', planOf()), '## Release plan of widgets\n\nNothing to release.\n');
  });

  it('summarizes each planned release by its workspace, version and lane, then what awaits approval with its commands, and the notices', () => {
    const summary = planSummary('release.config.ts', {
      ...planOf(STAGING),
      awaitingApproval: [
        Struct.assign(WAITING, {
          tag: 'widgets@1.2.0',
          version: '1.2.0',
        }),
      ],
      notices: ['@acme/widgets 1.1.0 was rejected, so it is never staged again.'],
    });

    assert.strictEqual(
      summary,
      `${unindent`
        ## Release plan of widgets

        - @acme/widgets 1.3.0 (npm) into prod under \`latest\`

        ### Awaiting approval

        - @acme/widgets 1.2.0 (widgets@1.2.0): approve with \`npx release-kit approve --config release.config.ts @acme/widgets@1.2.0\`, or reject with \`npx release-kit reject --config release.config.ts @acme/widgets@1.2.0\`.

        ### Notices

        - @acme/widgets 1.1.0 was rejected, so it is never staged again.
      `}\n`,
    );
  });

  it('summarizes each release of a files target with the files it attaches, and each complete draft it publishes', () => {
    const summary = planSummary('release.config.ts', {
      ...planOf(),
      filePublications: [publicationOf('1.2.0')],
      fileReleases: [FILE_RELEASE],
    });

    assert.strictEqual(
      summary,
      `${unindent`
        ## Release plan of widgets

        - @acme/widgets 1.3.0 (files) into prod, tagged widgets@1.3.0, attaching schema.json, widgets-1.3.0.tar.gz

        ### Complete drafts to publish

        - @acme/widgets 1.2.0 into prod, the draft GitHub Release on widgets@1.2.0
      `}\n`,
    );
  });

  it('names the files a release waits for, and each version waiting for a person with the command that attaches them', () => {
    const summary = planSummary('release.config.ts', {
      ...planOf(),
      fileReleases: [
        {
          ...FILE_RELEASE,
          awaited: ['widgets-1.3.0.tar.gz'],
          files: ['schema.json'],
        },
        {
          ...FILE_RELEASE,
          awaited: ['widgets-1.3.0.tar.gz'],
          files: [],
          workspace: '@acme/gadgets',
        },
      ],
      waitingFiles: [waitingArchive('1.2.0')],
    });

    assert.strictEqual(
      summary,
      `${unindent`
        ## Release plan of widgets

        - @acme/widgets 1.3.0 (files) into prod, tagged widgets@1.3.0, attaching schema.json, then waiting for a person to attach widgets-1.3.0.tar.gz
        - @acme/gadgets 1.3.0 (files) into prod, tagged widgets@1.3.0, then waiting for a person to attach widgets-1.3.0.tar.gz

        ### Waiting for files

        - @acme/widgets 1.2.0 waits for 1 file: widgets-1.2.0.tar.gz. In a checkout of widgets@1.2.0, attach with \`npx release-kit attach @acme/widgets@1.2.0 --config release.config.ts\`, or give the version up with a manual run of the release workflow whose \`reject\` input is \`@acme/widgets@1.2.0\`.
      `}\n`,
    );
  });

  it('summarizes each site release and site deployment, a sign-off awaited with the manual run that gives it', () => {
    const summary = planSummary('release.config.ts', {
      ...planOf(),
      siteDeploys: [
        {
          from: '1.2.0',
          lane: 'prod',
          prerelease: false,
          signOff: false,
          tag: 'site@1.3.0',
          version: '1.3.0',
          workspace: '@acme/site',
        },
        {
          lane: 'stable',
          prerelease: false,
          signOff: true,
          tag: 'site@1.3.0',
          version: '1.3.0',
          workspace: '@acme/site',
        },
      ],
      siteReleases: [
        {
          commit: 'c0ffee0000000000000000000000000000000001',
          lane: 'prod',
          prerelease: false,
          tag: 'site@1.3.0',
          version: '1.3.0',
          workspace: '@acme/site',
        },
      ],
    });

    assert.strictEqual(
      summary,
      `${unindent`
        ## Release plan of widgets

        - @acme/site 1.3.0 (pages) into prod, tagged site@1.3.0

        ### Site deployments

        - @acme/site 1.3.0 to prod from site@1.3.0, replacing 1.2.0

        ### Awaiting approval

        - @acme/site 1.3.0 to stable: sign off with a manual run of the release workflow with \`target\` @acme/site, \`version\` 1.3.0 and \`lane\` stable.
      `}\n`,
    );
  });
});
