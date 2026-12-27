import { assert, describe, it } from '@effect/vitest';
import { Effect } from 'effect';

import { type ProblemRow, problemsWith } from '#tests/helpers/config-references.ts';
import { FILES_TARGET, NPM_TARGET, OPEN_LANES, PAGES_TARGET } from '#tests/helpers/files-targets.ts';

describe('Config references of files targets', () => {
  it.effect.each<ProblemRow>([
    {
      fields: {
        lanes: OPEN_LANES,
        targets: [
          {
            files: [
              {
                file: 'schema.json',
                name: 'schema.json',
              },
              {
                file: 'LICENSE',
                name: 'LICENSE',
              },
              {
                file: 'dist/schema.json',
                name: 'schema.json',
              },
            ],
            kind: 'files',
            workspace: '@acme/widgets',
          },
        ],
      },
      problem: '`targets[0].files[2].name` is `schema.json`, the name of an earlier file of the target: a release holds one asset of a name; rename one',
      title: 'two files of one name',
    },
    {
      fields: {
        targets: [
          NPM_TARGET,
          {
            files: [
              {
                file: 'dist/widgets.tgz',
                name: 'acme-widgets-{version}.tgz',
              },
            ],
            kind: 'files',
            workspace: '@acme/widgets',
          },
        ],
      },
      problem: '`targets[1].files[0].name` is `acme-widgets-{version}.tgz`, the name `targets[0]` attaches its npm tarball under: a release holds one asset of a name; rename the file',
      title: 'the name of the npm tarball',
    },
    {
      fields: {
        lanes: OPEN_LANES,
        targets: [
          {
            files: [
              {
                name: 'acme-widgets-{version}-site.tar.gz',
                pack: ['dist'],
              },
            ],
            kind: 'files',
            workspace: '@acme/widgets',
          },
          PAGES_TARGET,
        ],
      },
      problem: '`targets[0].files[0].name` is `acme-widgets-{version}-site.tar.gz`, the name `targets[1]` attaches its site build under: a release holds one asset of a name; rename the file',
      title: 'the name of the site build',
    },
    {
      fields: {
        lanes: OPEN_LANES,
        targets: [
          PAGES_TARGET,
          {
            files: [
              {
                builder: 'person',
                file: 'dist/manual.pdf',
                name: 'manual.pdf',
              },
            ],
            kind: 'files',
            workspace: '@acme/widgets',
          },
        ],
      },
      problem: '`targets[1].files[0].builder` is `person`, but `targets[0]` deploys the same workspace’s site from the release, which would wait for the file: let the workflow build it, or ship it from a workspace of its own',
      title: 'a file built by a person beside a site',
    },
    {
      fields: {
        lanes: {
          prod: {
            approval: true,
            source: 'release',
          },
        },
        targets: [NPM_TARGET, FILES_TARGET, PAGES_TARGET],
      },
      problem:
        '`targets[1]` adds files to a GitHub Release that `targets[0]` and `targets[2]` would share with it, but the site is deployed from the published release, which waits for the approval on npm: ship the files, or the site, from a workspace of their own',
      title: 'files beside both an npm package and a site',
    },
    {
      fields: {
        lanes: OPEN_LANES,
        targets: [
          {
            files: [
              {
                file: 'schema.json',
                name: 'schema.json',
              },
              {
                builder: {
                  runsOn: ['self-hosted', 'Windows'],
                },
                file: 'dist/widgets.exe',
                name: 'widgets.exe',
              },
            ],
            kind: 'files',
            workspace: '@acme/widgets',
          },
        ],
      },
      problem: '`targets[0].files[1].builder.runsOn` names the Windows runner `Windows`, and release-kit runs on macOS and Linux only: build the file for Windows on one of those',
      title: 'a file built on a Windows runner',
    },
    {
      fields: {
        lanes: OPEN_LANES,
        targets: [FILES_TARGET, FILES_TARGET],
      },
      problem: '`targets[1]` ships `@acme/widgets` as `files` again: a workspace has at most one target of each kind; remove one',
      title: 'a second files target of one workspace',
    },
    {
      fields: {
        targets: [
          NPM_TARGET,
          {
            ...FILES_TARGET,
            tag: 'widgets@{version}',
          },
        ],
      },
      problem: '`targets[1]` is tagged `widgets@{version}`, but `targets[0]`, which ships the same workspace, `@acme/widgets@{version}`: the files of a workspace are attached to the one GitHub Release its targets share; give them the same `tag`',
      title: 'a tag of its own beside an npm target',
    },
  ])('reports $title', ({ fields, problem }) => {
    return Effect.gen(function* () {
      const problems = yield* problemsWith(fields);

      assert.deepStrictEqual(problems, [problem]);
    });
  });

  it.effect('takes the names of a tarball and a site build where no target of the workspace attaches them', () => {
    return Effect.gen(function* () {
      const problems = yield* problemsWith({
        lanes: OPEN_LANES,
        targets: [
          {
            files: [
              {
                file: 'dist/widgets.tgz',
                name: 'acme-widgets-{version}.tgz',
              },
              {
                name: 'acme-widgets-{version}-site.tar.gz',
                pack: ['dist'],
              },
            ],
            kind: 'files',
            workspace: '@acme/widgets',
          },
        ],
      });

      assert.deepStrictEqual(problems, []);
    });
  });
});
