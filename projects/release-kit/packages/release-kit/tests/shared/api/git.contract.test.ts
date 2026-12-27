import { NodeServices } from '@effect/platform-node';
import { describe, layer } from '@effect/vitest';
import { unindent } from '@microeinhundert/effect-kit';
import { git } from '@microeinhundert/git/testing';
import { temporaryDirectory, writeFiles } from '@microeinhundert/test-kit';
import { Effect, FileSystem, Option, Path, Predicate, Struct } from 'effect';
import { ChildProcess, ChildProcessSpawner } from 'effect/process';

import { Git } from '#src/shared/api/git.ts';
import { committedRepository } from '#tests/helpers/changesets-repository.ts';
import { COMMITTED_AT, makeWorld, RELEASED_COMMIT } from '#tests/helpers/fake-world.ts';
import { CHANGED_CHANGELOG, CHANGED_SOURCE, GIT_READ_CONTRACT, type GitFacts, LEFT_CHANGES, RELEASED_CHANGELOG, secondsOf } from '#tests/helpers/platform-contracts.ts';
import { inWorld } from '#tests/helpers/world-services.ts';

/**
 * The commit the fake's checkout is on, one on top of {@link RELEASED_COMMIT}.
 */
const CHANGED_COMMIT = 'c0ffee0000000000000000000000000000000002';

/**
 * The facts of the fake's checkout, at the root the world holds it in.
 */
const WORLD_FACTS: GitFacts = {
  committedAt: secondsOf(COMMITTED_AT),
  head: CHANGED_COMMIT,
  outside: '/elsewhere',
  released: RELEASED_COMMIT,
  root: '/repository',
};

/**
 * A signing program in place of `gpg`: it signs with an empty signature, and says so when it is to verify one. It reads
 * what git gives it to its end first, since git refuses a signature where the program ended before git had written it.
 */
const SIGNER = unindent`
  #!/bin/sh
  cat > /dev/null
  echo '[GNUPG:] SIG_CREATED ' >&2
  echo '-----BEGIN PGP SIGNATURE-----'
  echo '-----END PGP SIGNATURE-----'
`;

/**
 * Has a repository sign its commits and show each signature with it, as somebody who signs may have set git up for
 * every repository of theirs: `git log` then prints what the signing program says of a commit before the commit.
 */
const showSignatures = Effect.fnUntraced(function* (root: string) {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  const signer = path.join(root, '.git', 'signer');

  yield* fileSystem.writeFileString(signer, SIGNER);
  yield* fileSystem.chmod(signer, 0o755);
  yield* git(root, ['config', 'gpg.program', signer]);
  yield* git(root, ['config', 'commit.gpgSign', 'true']);
  yield* git(root, ['config', 'user.signingKey', 'widgets']);
  yield* git(root, ['config', 'log.showSignature', 'true']);
}, Effect.orDie);

/**
 * A temporary repository of the contract's facts, read by git itself.
 */
const releasedRepository = Effect.fn('releasedRepository')(function* () {
  const root = yield* committedRepository({
    'CHANGELOG.md': RELEASED_CHANGELOG,
  });

  yield* showSignatures(root);
  yield* git(root, ['tag', 'widgets@1.0.0']);

  const released = yield* git(root, ['rev-parse', 'HEAD']);

  yield* writeFiles(root, {
    'CHANGELOG.md': CHANGED_CHANGELOG,
    'src/index.ts': CHANGED_SOURCE,
  }).pipe(Effect.orDie);

  yield* git(root, ['add', '--all']);
  yield* git(root, ['commit', '--quiet', '--message', 'Change']);
  yield* git(root, ['tag', 'widgets@1.0.1']);
  yield* git(root, ['mv', 'CHANGELOG.md', 'HISTORY.md']);

  yield* writeFiles(root, {
    '.git/info/exclude': 'dist/\n',
    'dist/widgets': 'built',
    'notes/a "first" draft.txt': 'Widgets',
  }).pipe(Effect.orDie);

  const committed = yield* git(root, ['show', '--no-patch', '--no-show-signature', '--format=%ct', 'HEAD']);

  const facts: GitFacts = {
    committedAt: committed,
    head: yield* git(root, ['rev-parse', 'HEAD']),
    outside: yield* temporaryDirectory().pipe(Effect.orDie),
    released,
    root,
  };

  return facts;
});

/**
 * How a command names the working directory it is started in.
 */
const WORKING_DIRECTORY = '.';

/**
 * A spawner that starts every command without a folder of its own in the given folder, as a job started there would:
 * the live layer's commands on the checkout run in the working directory, which they name as `.`.
 */
const spawningIn = (spawner: ChildProcessSpawner.ChildProcessSpawner['Service'], folder: string) => {
  return ChildProcessSpawner.make((command) => {
    if (!ChildProcess.isStandardCommand(command) || (Predicate.isNotUndefined(command.options.cwd) && command.options.cwd !== WORKING_DIRECTORY)) {
      return spawner.spawn(command);
    }

    return spawner.spawn(
      ChildProcess.make(command.command, command.args, {
        ...command.options,
        cwd: folder,
      }),
    );
  });
};

describe('the git reads contract', () => {
  layer(NodeServices.layer)('on the fake', (it) => {
    it.effect.each(GIT_READ_CONTRACT)('$title', ({ check }) => {
      return Effect.gen(function* () {
        const world = yield* makeWorld((empty) => {
          return Struct.assign(empty, {
            checkoutRoot: Option.some(WORLD_FACTS.root),
            commit: CHANGED_COMMIT,
            history: [RELEASED_COMMIT, CHANGED_COMMIT],
            tags: {
              'widgets@1.0.0': RELEASED_COMMIT,
              'widgets@1.0.1': CHANGED_COMMIT,
            },
            trees: {
              [CHANGED_COMMIT]: {
                'CHANGELOG.md': CHANGED_CHANGELOG,
                'src/index.ts': CHANGED_SOURCE,
              },
              [RELEASED_COMMIT]: {
                'CHANGELOG.md': RELEASED_CHANGELOG,
              },
            },
            workingTree: {
              changed: LEFT_CHANGES,
              committedAt: COMMITTED_AT,
            },
          });
        });

        yield* inWorld(world, 'contract')(check(WORLD_FACTS));
      });
    });
  });

  layer(NodeServices.layer)('on the live service over a temporary repository', (it) => {
    it.effect.each(GIT_READ_CONTRACT)('$title', ({ check }) => {
      return Effect.gen(function* () {
        const childProcessSpawner = yield* ChildProcessSpawner.ChildProcessSpawner;
        const facts = yield* releasedRepository();

        yield* check(facts).pipe(Effect.provideServiceEffect(Git, Git.make), Effect.provideService(ChildProcessSpawner.ChildProcessSpawner, spawningIn(childProcessSpawner, facts.root)));
      });
    });
  });
});
