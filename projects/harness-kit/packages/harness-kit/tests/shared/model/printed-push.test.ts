import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { assertNone, assertSome } from '@effect/vitest/utils';
import { gitRun } from '@microeinhundert/git';
import { temporaryDirectory } from '@microeinhundert/test-kit';
import { Array, Duration, Effect, Option } from 'effect';

import { printedMerge, printedPush } from '#src/shared/model/printed-push.ts';

/**
 * The push of `HEAD` to a branch of `origin`.
 */
const pushTo = (target: string) => {
  return printedPush({
    remote: 'origin',
    source: Option.none(),
    target: Option.some(target),
    tracks: false,
  });
};

/**
 * Names that are a branch's or come close to one: what `git check-ref-format` refuses, each beside what it takes.
 */
const NAMES = Array.map(
  [
    ['', 'a'],
    ['a..b', 'a.b'],
    ['a@{b', 'a@b', '@', 'a{b'],
    ['a//b', '/a', 'a/', 'a/b'],
    ['.a', 'a/.b', 'a.', 'a./b'],
    ['a.lock', 'a.lock/b', 'a.locks', 'lock'],
    ['a b', 'a~b', 'a^b', 'a:b', 'a?b', 'a*b', 'a[b', 'a\\b', 'a]b'],
    ['--force', '+a', 'refs/heads/a', '日本', "it's"],
  ].flat(),
  (name) => {
    return {
      name,
    };
  },
);

layer(NodeServices.layer)('the pushes a message prints', (it) => {
  it.effect.each(NAMES)('there is one to "$name" where git takes that for a branch, and only then', ({ name }) => {
    return Effect.gen(function* () {
      const folder = yield* temporaryDirectory();
      const { exitCode } = yield* gitRun(folder, ['check-ref-format', `refs/heads/${name}`], Duration.seconds(10));

      assert.strictEqual(Option.isSome(pushTo(name)), exitCode === 0);
    });
  });

  it('names the branch in full on both sides, and HEAD alone where none is named', () => {
    const push = {
      remote: 'origin',
      source: Option.some('topic'),
      target: Option.none(),
      tracks: false,
    };

    assertSome(printedPush(push), 'git push origin refs/heads/topic:refs/heads/topic');
    assertSome(
      printedPush({
        ...push,
        target: Option.some("it's"),
      }),
      "git push origin 'refs/heads/topic:refs/heads/it'\\''s'",
    );
    assertSome(
      printedPush({
        ...push,
        source: Option.none(),
        tracks: true,
      }),
      'git push -u origin HEAD',
    );
  });

  it('there is none to a remote or from a branch that cannot be printed', () => {
    const push = {
      remote: 'origin',
      source: Option.some('a\u2028b'),
      target: Option.some('topic'),
      tracks: false,
    };

    assertNone(printedPush(push));
    assertNone(
      printedPush({
        ...push,
        remote: 'a\nb',
        source: Option.none(),
      }),
    );
  });

  it('a merge names the branch as it was fetched, in full, and there is none of a name that is no branch’s', () => {
    assertSome(printedMerge('origin', 'tags/v1'), 'git merge refs/remotes/origin/tags/v1');
    assertNone(printedMerge('origin', 'a:b'));
    assertNone(printedMerge('origin', 'a\u202Eb'));
  });
});
