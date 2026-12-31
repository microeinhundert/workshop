import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { failing, type FileTree, printing, type ProcessAnswer, scriptedSpawner, signalled, type StartedProcess, temporaryDirectory, withEnvironment } from '@microeinhundert/test-kit';
import { Array, Effect, Function, Layer, Path, Ref, Schema, String } from 'effect';
import { Digest } from 'effect/crypto';
import { ChildProcessSpawner } from 'effect/process';

import { preparedUpload } from '#src/features/upload/lib/prepared-upload.ts';

/**
 * An invented ID of the owner's page.
 */
const PAGE_ID = '00000000-0000-4000-8000-000000000001';

/**
 * An invented ID of the trial page.
 */
const TRIAL_ID = '00000000-0000-4000-8000-000000000002';

/**
 * A home folder with the address of both pages, and a page that is built.
 */
const READY = {
  'home/.config/owner-dashboard/page': `${PAGE_ID}\n`,
  'home/.config/owner-dashboard/trial-page': `${TRIAL_ID}\n`,
  'page/dist/assets/app.js': 'start();',
  'page/dist/index.html': '<!doctype html>',
};

/**
 * A working copy where everything is committed and every script passes.
 */
const passing = (line: string): ProcessAnswer => {
  if (String.includes(line, 'rev-parse')) {
    return printing('0123456789abcdef0123456789abcdef01234567\n');
  }

  return printing('');
};

/**
 * Prepares an upload on these files and answers of the programs, and gives how it ended and what was started.
 */
const prepared = Effect.fnUntraced(function* (files: FileTree, answer: (line: string) => ProcessAnswer, isTrial: boolean) {
  const path = yield* Path.Path;
  const root = yield* temporaryDirectory(files);
  const started = yield* Ref.make<readonly StartedProcess[]>([]);

  const outcome = yield* preparedUpload({
    isTrial,
    page: path.join(root, 'page'),
    repository: root,
  }).pipe(
    Effect.provideService(ChildProcessSpawner.ChildProcessSpawner, scriptedSpawner(started, answer)),
    withEnvironment({
      HOME: path.join(root, 'home'),
    }),
    Effect.result,
  );

  const programs = yield* Ref.get(started);

  const lines = Array.map(programs, ({ line }) => {
    return line;
  });

  return {
    lines,
    outcome,
    root,
  };
});

/**
 * Reads the text of an upload.
 */
const decodeUpload = Schema.decodeUnknownEffect(Schema.fromJsonString(Schema.Json));

layer(Layer.merge(NodeServices.layer, Digest.layerWebCrypto))('The prepared upload', (it) => {
  it.effect('names each file, the commit and the page, after every check and the build', () => {
    return Effect.gen(function* () {
      const { lines, outcome, root } = yield* prepared(READY, passing, false);
      const text = yield* Effect.fromResult(outcome);
      const upload = yield* decodeUpload(text);
      const scripts = Array.filter(lines, String.startsWith('npx'));

      assert.deepStrictEqual(upload, {
        files: [
          {
            as: 'assets/app.js',
            path: `${root}/page/dist/assets/app.js`,
            sha256: '13a8d0beb4f6662bd61bd189e0000465fe0c848ee5dd090bae85b8860bd44f87',
          },
          {
            as: 'index.html',
            path: `${root}/page/dist/index.html`,
            sha256: 'fe26c59e91ac8de694b2531dc3bdc1b7faf471d3d7e4e00870af60f5f22897cb',
          },
        ],
        label: '0123456789',
        slug: PAGE_ID,
      });

      assert.sameMembers(Array.take(scripts, 4), ['npx --no-install vp run fmt:check', 'npx --no-install vp run lint', 'npx --no-install vp run typecheck', 'npx --no-install vp run test']);
      assert.deepStrictEqual(Array.drop(scripts, 4), ['npx --no-install vp run build']);
    });
  });

  it.effect('is for the trial page where it is asked for', () => {
    return Effect.gen(function* () {
      const { outcome } = yield* prepared(READY, passing, true);
      const text = yield* Effect.fromResult(outcome);

      assert.include(text, TRIAL_ID);
      assert.notInclude(text, PAGE_ID);
    });
  });

  it.effect.each([
    {
      answer: passing,
      files: {
        'page/dist/index.html': '',
      },
      name: 'the address is missing',
      says: 'Write the ID of the artifact',
      scripts: 0,
    },
    {
      answer: passing,
      files: {
        'home/.config/owner-dashboard/page': 'secret-address',
      },
      name: 'the address is no ID',
      says: 'does not hold the ID of an artifact',
      scripts: 0,
    },
    {
      answer: (line: string) => {
        if (String.includes(line, 'diff')) {
          return printing('page/a.ts\0');
        }

        return passing(line);
      },
      files: READY,
      name: 'a change is not committed',
      says: 'Not committed:\npage/a.ts',
      scripts: 0,
    },
    {
      answer: (line: string) => {
        if (String.includes(line, 'ls-files')) {
          return printing('page/new.ts\0');
        }

        return passing(line);
      },
      files: READY,
      name: 'a new file is not committed',
      says: 'Not committed:\npage/new.ts',
      scripts: 0,
    },
    {
      answer: (line: string) => {
        if (String.endsWith(line, 'run lint')) {
          return failing('one problem');
        }

        return passing(line);
      },
      files: READY,
      name: 'a check fails',
      says: 'The script lint of the page failed, so nothing is uploaded. It said:\none problem',
      scripts: 4,
    },
    {
      answer: (line: string) => {
        if (String.endsWith(line, 'run test')) {
          return {
            ...signalled('SIGKILL'),
            stdout: 'ran out of memory',
          };
        }

        return passing(line);
      },
      files: READY,
      name: 'a check is stopped by the system',
      says: 'ran out of memory',
      scripts: 4,
    },
    {
      answer: Function.constant(failing('not a repository')),
      files: READY,
      name: 'git cannot answer',
      says: 'Git could not say what is committed',
      scripts: 0,
    },
    {
      answer: passing,
      files: {
        'home/.config/owner-dashboard/page': PAGE_ID,
      },
      name: 'the build left nothing',
      says: 'The build cannot be read',
      scripts: 5,
    },
    {
      answer: passing,
      files: {
        'home/.config/owner-dashboard/page': PAGE_ID,
        'page/dist/app.js': '',
      },
      name: 'the build has no start',
      says: 'no index.html',
      scripts: 5,
    },
  ])('is refused where $name', ({ answer, files, says, scripts }) => {
    return Effect.gen(function* () {
      const { lines, outcome } = yield* prepared(files, answer, false);
      const refusal = yield* Effect.flip(Effect.fromResult(outcome));

      assert.include(refusal.message, says);
      assert.notInclude(refusal.message, 'secret-address');
      assert.isAtMost(Array.countBy(lines, String.startsWith('npx')), scripts);
    });
  });
});
