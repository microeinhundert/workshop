import { Console, Effect } from 'effect';
import { Command, Flag } from 'effect/cli';

import { createSigningKey } from '#src/features/version-list/lib/signing-key.ts';

/**
 * The flags of `create-key`.
 */
interface CreateKeyFlags {
  readonly privateKey: string;
}

/**
 * Creates a key pair and prints the public key alone.
 */
const createKey = Effect.fn('createKey')(function* ({ privateKey }: CreateKeyFlags) {
  const publicKey = yield* createSigningKey(privateKey);

  yield* Console.log(publicKey);
});

/**
 * `create-key`: creates the key pair that Version lists are signed with.
 */
export const createKeyCommand = Command.make(
  'create-key',
  {
    privateKey: Flag.Path('private-key').pipe(Flag.withDescription('The file the private key is written into, which must not exist yet. Only its owner can read it, and it belongs in no repository')),
  },
  createKey,
).pipe(Command.withDescription('Create the Ed25519 key pair that Version lists are signed with, and print the public key an app that trusts them is built with. The private key is never printed'));
