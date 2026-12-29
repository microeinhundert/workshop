import { assert, layer } from '@effect/vitest';
import { deepStrictEqual } from '@effect/vitest/utils';
import { printedBy } from '@microeinhundert/test-kit';
import { Array, Effect, FileSystem, Path, String, Struct } from 'effect';

import { listSigner } from '#src/features/version-list/lib/list-signer.ts';
import { readSigningKey } from '#src/features/version-list/lib/signing-key.ts';
import { AppSeal } from '#src/shared/api/app-seal.ts';
import { COMMAND_PLATFORM, createdKey } from '#tests/helpers/command-platform.ts';
import { PLAYER } from '#tests/helpers/example-products.ts';
import { furtherArguments, removalArguments, runRemoveViewer, runSignViewer, viewerArguments, viewerListIn } from '#tests/helpers/signing-runs.ts';
import { WHOLE_SEAL } from '#tests/helpers/whole-seal.ts';

/**
 * A list that a key has signed with one Version of the viewer, 1.4.0.
 */
const begunList = Effect.gen(function* () {
  const key = yield* createdKey;
  const { args, list } = yield* viewerArguments(key.file);

  yield* runSignViewer(args);

  return {
    args,
    key,
    list,
  };
});

/**
 * What a signing refuses, with the text of the list before and after it.
 */
const refusalOf = Effect.fnUntraced(function* (list: string, args: readonly string[]) {
  const fileSystem = yield* FileSystem.FileSystem;
  const before = yield* fileSystem.readFileString(list);
  const { message } = yield* Effect.flip(runSignViewer(args));

  return {
    after: yield* fileSystem.readFileString(list),
    before,
    message,
  };
});

/**
 * A machine that finds every seal whole, and on which something else happens while it checks one.
 */
const sealDuring = Effect.fnUntraced(function* <Failure, Services>(step: Effect.Effect<void, Failure, Services>) {
  const services = yield* Effect.context<Services>();

  return AppSeal.of({
    ...WHOLE_SEAL,
    check: () => {
      return Effect.orDie(Effect.provideContext(step, services));
    },
  });
});

// A test console per case, so each reads only what its own run printed.
layer(COMMAND_PLATFORM, {
  buildPerTest: true,
})('Signing a further Version', (it) => {
  it.effect('adds it to the list under the next number, and keeps every other one as it was', () => {
    return Effect.gen(function* () {
      const { key, list } = yield* begunList;
      const before = yield* viewerListIn(list, key.logText);

      const args = yield* furtherArguments({
        key: key.file,
        list,
        protocol: '4',
        version: '1.5.0',
      });

      const { logText } = yield* printedBy(runSignViewer(args));
      const { sequence, versions } = yield* viewerListIn(list, key.logText);

      assert.strictEqual(logText, `signed ${list} as number 2 with the key ${key.logText}`);
      assert.strictEqual(sequence, 2);
      deepStrictEqual(Array.map(versions, Struct.pick(['protocol', 'version'])), [
        {
          protocol: 3,
          version: '1.4.0',
        },
        {
          protocol: 4,
          version: '1.5.0',
        },
      ]);
      deepStrictEqual(Array.take(versions, 1), before.versions);
    });
  });

  it.effect('goes on with the spare key where a person names the one that has signed the list', () => {
    return Effect.gen(function* () {
      const { key, list } = yield* begunList;
      const spare = yield* createdKey;

      const args = yield* furtherArguments({
        key: spare.file,
        list,
        version: '1.5.0',
      });

      const { logText } = yield* printedBy(runSignViewer([...args, '--current-key', key.logText]));
      const { sequence, versions } = yield* viewerListIn(list, spare.logText);

      assert.include(logText, `with the key ${spare.logText}`);
      assert.strictEqual(sequence, 2);
      assert.lengthOf(versions, 2);
    });
  });

  it.effect('takes no list that another key has signed, and says how to name that key', () => {
    return Effect.gen(function* () {
      const { list } = yield* begunList;
      const spare = yield* createdKey;

      const args = yield* furtherArguments({
        key: spare.file,
        list,
        version: '1.5.0',
      });

      const { after, before, message } = yield* refusalOf(list, args);

      assert.strictEqual(message, `${list} is no list to go on with. No trusted key has signed the list as it is. Where another key has signed it, name that public key with --current-key`);
      assert.strictEqual(after, before);
    });
  });

  it.effect('takes no file that is no signed list', () => {
    return Effect.gen(function* () {
      const fileSystem = yield* FileSystem.FileSystem;
      const { key, list } = yield* begunList;

      yield* fileSystem.writeFileString(list, '<html></html>');

      const args = yield* furtherArguments({
        key: key.file,
        list,
        version: '1.5.0',
      });

      const { after, before, message } = yield* refusalOf(list, args);

      assert.strictEqual(message, `${list} is no list to go on with. SchemaError(Expected a valid JSON string).`);
      assert.strictEqual(after, before);
    });
  });

  it.effect('takes no list of another product, and says of which it is and nothing of keys', () => {
    return Effect.gen(function* () {
      const fileSystem = yield* FileSystem.FileSystem;
      const { key, list } = yield* begunList;
      const signingKey = yield* readSigningKey(key.file);

      const ofPlayer = yield* listSigner(PLAYER)(signingKey, {
        sequence: 1,
        versions: [],
      });

      yield* fileSystem.writeFileString(list, ofPlayer);

      const args = yield* furtherArguments({
        key: key.file,
        list,
        version: '1.5.0',
      });

      const { after, before, message } = yield* refusalOf(list, args);

      assert.strictEqual(message, `${list} is no list to go on with. The list is of another product. It names invalid.example.player.`);
      assert.strictEqual(after, before);
    });
  });

  it.effect('takes no list that somebody changed after it was signed', () => {
    return Effect.gen(function* () {
      const fileSystem = yield* FileSystem.FileSystem;
      const { key, list } = yield* begunList;
      const text = yield* fileSystem.readFileString(list);

      yield* fileSystem.writeFileString(list, String.replace(text, '1.4.0', '1.3.0'));

      const args = yield* furtherArguments({
        key: key.file,
        list,
        version: '1.5.0',
      });

      const { after, before, message } = yield* refusalOf(list, args);

      assert.include(message, 'No trusted key has signed the list as it is.');
      assert.strictEqual(after, before);
    });
  });

  it.effect('undoes nothing that somebody else does to the list while the archive is checked', () => {
    return Effect.gen(function* () {
      const { key, list } = yield* begunList;

      const args = yield* furtherArguments({
        key: key.file,
        list,
        version: '1.5.0',
      });

      const seal = yield* sealDuring(runRemoveViewer(removalArguments(key.file, list, '1.4.0')));
      const { message } = yield* Effect.flip(Effect.provideService(runSignViewer(args), AppSeal, seal));
      const { sequence, versions } = yield* viewerListIn(list, key.logText);

      assert.strictEqual(message, `${list} has changed since it was read, so nothing was signed. Run the command again`);
      assert.strictEqual(sequence, 2);
      deepStrictEqual(versions, []);
    });
  });

  it.effect('begins no list in the place of one that appears while the archive is checked', () => {
    return Effect.gen(function* () {
      const fileSystem = yield* FileSystem.FileSystem;
      const { file } = yield* createdKey;
      const { args, list } = yield* viewerArguments(file);

      const seal = yield* sealDuring(fileSystem.writeFileString(list, 'another list'));
      const { message } = yield* Effect.flip(Effect.provideService(runSignViewer(args), AppSeal, seal));
      const text = yield* fileSystem.readFileString(list);

      assert.strictEqual(message, `${list} has changed since it was read, so nothing was signed. Run the command again`);
      assert.strictEqual(text, 'another list');
    });
  });

  it.effect('takes the place of no Version that is listed already', () => {
    return Effect.gen(function* () {
      const { key, list } = yield* begunList;

      const args = yield* furtherArguments({
        key: key.file,
        list,
        protocol: '4',
        version: '1.4.0',
      });

      const { after, before, message } = yield* refusalOf(list, args);

      assert.strictEqual(message, `${list} names 1.4.0 for darwin-arm64 already. Give the new build a number of its own`);
      assert.strictEqual(after, before);
    });
  });

  it.effect('begins no list where a person forgets which one there is', () => {
    return Effect.gen(function* () {
      const fileSystem = yield* FileSystem.FileSystem;
      const { key, list } = yield* begunList;
      const other = `${list}.other`;

      const args = yield* furtherArguments({
        key: key.file,
        list: other,
        version: '1.5.0',
      });

      const { message } = yield* Effect.flip(runSignViewer(args));
      const isWritten = yield* fileSystem.exists(other);

      assert.strictEqual(message, `${other} does not exist. Name the list that is published, or begin the first one with --new-list`);
      assert.isFalse(isWritten);
    });
  });

  it.effect('begins no list in a folder that is not there, and says so before it checks the archive', () => {
    return Effect.gen(function* () {
      const path = yield* Path.Path;
      const { file: key } = yield* createdKey;
      const { args, list } = yield* viewerArguments(key);
      const folder = path.join(path.dirname(list), 'missing');

      const elsewhere = Array.map(args, (arg) => {
        if (arg !== list) {
          return arg;
        }

        return path.join(folder, 'list.json');
      });

      const seal = yield* sealDuring(Effect.die('the archive was checked'));
      const { message } = yield* Effect.flip(Effect.provideService(runSignViewer(elsewhere), AppSeal, seal));

      assert.strictEqual(message, `${folder} does not exist. Make the folder first, or name a file in one that does`);
    });
  });

  it.effect('begins no list in the place of one that is there', () => {
    return Effect.gen(function* () {
      const { args, list } = yield* begunList;
      const { after, before, message } = yield* refusalOf(list, args);

      assert.strictEqual(message, `${list} exists already. Leave --new-list out to add to it`);
      assert.strictEqual(after, before);
    });
  });
});
