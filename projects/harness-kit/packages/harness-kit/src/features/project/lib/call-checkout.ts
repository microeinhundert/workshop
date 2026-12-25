import { Effect, Option, Path } from 'effect';

import { ProjectResolver } from '#src/features/project/model/project-resolver.ts';
import { type Checkout, commonGitDir, counterpartIn, findCheckout } from '#src/features/session/api/git-checkout.ts';

/**
 * Whether two checkouts are working copies of one repository.
 */
const isSameRepository = Effect.fnUntraced(function* (one: Checkout, other: Checkout) {
  const shared = yield* commonGitDir(one);
  const otherShared = yield* commonGitDir(other);

  return shared === otherShared;
});

/**
 * The checkout a call that ran in `cwd` works in, for a Policy that works in the given folder: the working copy `cwd`
 * lies in where that is one of the session's repository, such as the linked worktree of an agent whose session started
 * in the main checkout, which the Policy's folder names. Otherwise the folder's own: where `cwd` lies in another
 * repository or in none, and where the folder lies in another checkout than the session, since the files the call names
 * put it there. None for a folder outside a repository.
 */
export const callCheckout = Effect.fn('callCheckout')(function* (folder: string, cwd: string) {
  const projectResolver = yield* ProjectResolver;
  const own = yield* findCheckout(folder);
  const called = yield* findCheckout(cwd);
  const sessionRoot = yield* projectResolver.repositoryRoot(Option.some(cwd));

  if (Option.isNone(own) || Option.isNone(called) || own.value.root !== sessionRoot) {
    return own;
  }

  if (yield* isSameRepository(own.value, called.value)) {
    return called;
  }

  return own;
});

/**
 * The folder a Policy that works in the given one works in for a file: its counterpart in the checkout the file lies in
 * where that is another working copy of the folder's repository, such as the linked worktree of an agent whose session
 * started in the main checkout; otherwise the folder itself, also for a file in another repository or in none.
 */
export const folderForFile = Effect.fn('folderForFile')(function* (folder: string, file: string) {
  const path = yield* Path.Path;
  const own = yield* findCheckout(folder);
  const holding = yield* findCheckout(path.dirname(file));

  if (Option.isNone(own) || Option.isNone(holding) || !(yield* isSameRepository(own.value, holding.value))) {
    return folder;
  }

  return yield* counterpartIn(holding.value, own.value, folder);
});
