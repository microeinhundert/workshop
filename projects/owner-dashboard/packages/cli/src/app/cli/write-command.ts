import { Console, Effect, Schema } from 'effect';
import { Argument, Command, Flag } from 'effect/cli';

import { trialFlag } from '#src/app/cli/trial-flag.ts';
import { checkedWrite } from '#src/features/writing/lib/checked-write.ts';
import { pageIdOf } from '#src/shared/api/page-id.ts';
import { databaseCallText } from '#src/shared/model/database-call.ts';
import { DocumentPathSchema } from '#src/shared/model/document-path.ts';

/**
 * `write`: checks what a session wants to store, and prints the call that stores it.
 */
export const writeCommand = Command.make(
  'write',
  {
    document: Argument.String('document').pipe(Argument.withSchema(DocumentPathSchema), Argument.withDescription('Where the document is stored, such as merges/basket-kept')),
    fields: Argument.String('fields').pipe(Argument.withSchema(Schema.fromJsonString(Schema.JsonObject)), Argument.withDescription('The fields that change, as one JSON object; null takes a field away')),
    ownerSaid: Flag.Boolean('owner-said').pipe(Flag.withDefault(false), Flag.withDescription('The owner told you so in their own words, in a chat, an issue or a comment; never for a conclusion of an agent')),
    trial: trialFlag,
    version: Flag.Int('if-version').pipe(Flag.optional, Flag.withDescription('The version you last read or wrote; leave it out for a document that does not exist yet')),
  },
  Effect.fn('write')(function* ({ document, fields, ownerSaid, trial, version }) {
    const slug = yield* pageIdOf(trial);

    const write = yield* checkedWrite({
      fields,
      isOwnerSaid: ownerSaid,
      path: document,
      version,
    });

    const text = yield* databaseCallText({
      ops: [write],
      slug,
    });

    yield* Console.log(text);
  }),
).pipe(Command.withDescription('Check what you want to store on the Dashboard, and print the arguments of db_write that store it'));
