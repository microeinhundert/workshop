import { assert, describe, it } from '@effect/vitest';
import { CliError } from 'effect/cli';

import { NoDocumentedProjects, ProjectMetadataMissing, SitePartNotReady, SitePathTaken } from '#src/app/cli/assemble-failures.ts';

describe('The failures of the docs assembler', () => {
  it('tell a person what to build or run, in their message alone', () => {
    const missing = ProjectMetadataMissing.make({
      cause: new Error('no such file'),
      message: 'dist/project.json is missing: build the docs app again.',
    });

    const none = NoDocumentedProjects.make({
      message: 'no projects/*/apps/docs has built docs: build them first.',
    });

    const notReady = SitePartNotReady.make({
      message: 'apps/catalogue is not built: run npm run build in it.',
    });

    const taken = SitePathTaken.make({
      message: 'apps/catalogue asks for /alpha/, which a project has.',
    });

    assert.strictEqual(notReady[CliError.userMessage], 'apps/catalogue is not built: run npm run build in it.');
    assert.strictEqual(taken[CliError.userMessage], 'apps/catalogue asks for /alpha/, which a project has.');
    assert.strictEqual(missing[CliError.userMessage], 'dist/project.json is missing: build the docs app again.');
    assert.strictEqual(none[CliError.userMessage], 'no projects/*/apps/docs has built docs: build them first.');
  });
});
