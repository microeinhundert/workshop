import { NodeServices } from '@effect/platform-node';
import { D1Client } from '@effect/sql-d1';
import { assert, layer } from '@effect/vitest';
import { Array, DateTime, Effect, Filter, Option, pipe, Result, Schema, Struct } from 'effect';
import { Reactivity } from 'effect/reactivity';

import { openD1Database } from '#src/app/d1-database.ts';
import { SqlGenerationFavorites } from '#src/features/generations/api/sql-generation-favorites.ts';
import { SqlGenerationGroups } from '#src/features/generations/api/sql-generation-groups.ts';
import { SqlGenerations } from '#src/features/generations/api/sql-generations.ts';
import { ListedGenerationSchema } from '#src/features/generations/model/listed-generations.ts';
import { SqlSnapshotCollections } from '#src/features/snapshots/api/sql-snapshot-collections.ts';
import { MAX_LISTED_COLLECTION_MEMBERS } from '#src/features/snapshots/model/snapshot-collections.ts';
import { SQL_NAMING } from '#src/shared/api/database/sql-naming.ts';
import { OWNER } from '#tests/helpers/addresses.ts';
import { emptyGroup, generation, repeatJoining } from '#tests/helpers/generation-records.ts';
import { localD1, restartableD1 } from '#tests/helpers/local-d1.ts';
import { SUMMER_ID } from '#tests/helpers/snapshot-collection-fixtures.ts';
import { commonsSnapshotTakenOn } from '#tests/helpers/snapshot-fixtures.ts';
import { tableNames } from '#tests/helpers/table-names.ts';
import { userRecords } from '#tests/helpers/user-records.ts';

/**
 * When the generation of the favorites case is marked a favorite.
 */
const FAVORITED = DateTime.makeUnsafe('2026-01-02T00:00:00.000Z');

/**
 * The snapshot the collection test puts in a collection.
 */
const ADA = commonsSnapshotTakenOn(1, '2026-05-01');

/**
 * Time a test may take to start workerd and run its statements.
 */
const WORKERD_TIMEOUT = 30_000;

layer(NodeServices.layer, {
  timeout: WORKERD_TIMEOUT,
})('D1 database', (it) => {
  it.effect(
    'migrates a D1 database to the code’s schema through a client whose opening scope has closed',
    () => {
      return Effect.gen(function* () {
        const binding = yield* localD1;
        // `openD1Database` closes the scope `D1Client.make` ran in before it returns; migrating afterwards guards the
        // reliance on `D1Client.make` registering no finalizer that would close the client with that scope.
        const database = yield* openD1Database(binding);

        const before = yield* database.migrator.status;
        const unmigratedTables = yield* tableNames(database.sql);

        assert.lengthOf(before.applied, 0);
        assert.notInclude(unmigratedTables, 'schema_migrations');
        const status = yield* database.migrator.migrate;

        assert.deepStrictEqual(status.pending, []);
        const tables = yield* tableNames(database.sql);

        assert.include(tables, 'generations');
      });
    },
    WORKERD_TIMEOUT,
  );

  it.effect(
    'rolls back a whole batch when one of its statements fails',
    () => {
      return Effect.gen(function* () {
        const binding = yield* localD1;

        const client = yield* D1Client.make({
          ...SQL_NAMING,
          db: binding,
        }).pipe(Effect.provideServiceEffect(Reactivity.Reactivity, Reactivity.make));

        yield* Effect.flip(client.batch([client`CREATE TABLE tags (id TEXT PRIMARY KEY)`, client`INSERT INTO missing_table VALUES (1)`]));

        const tables = yield* tableNames(client);

        assert.notInclude(tables, 'tags');
      });
    },
    WORKERD_TIMEOUT,
  );

  it.effect(
    'keeps favorites in D1: marks one, lists it with its favorite time and clears it with the tombstone',
    () => {
      return Effect.gen(function* () {
        const binding = yield* localD1;
        const database = yield* openD1Database(binding);
        yield* database.migrator.migrate;
        const records = userRecords(database, OWNER);
        const generations = new SqlGenerations(records);
        const favorites = new SqlGenerationFavorites(records);
        yield* generations.claim(generation('Ready'));

        yield* favorites.favorite(generation('Ready').ref, FAVORITED);

        const page = yield* favorites.list({});
        yield* generations.save(generation('Ready').delete(FAVORITED));
        const afterDeletion = yield* favorites.list({});

        const favoritedAt = Array.filterMap(page.items, (item) => {
          return pipe(item, Filter.fromPredicate(Schema.is(ListedGenerationSchema)), Result.map(Struct.get('favoritedAt')));
        });

        assert.deepStrictEqual(favoritedAt, [FAVORITED]);
        assert.lengthOf(afterDeletion.items, 0);
      });
    },
    WORKERD_TIMEOUT,
  );

  it.effect(
    'moves a generation into a new group in D1, storing the group and its repeat in the same batch',
    () => {
      return Effect.gen(function* () {
        const binding = yield* localD1;
        const database = yield* openD1Database(binding);
        yield* database.migrator.migrate;
        const records = userRecords(database, OWNER);
        const generations = new SqlGenerations(records);
        const groups = new SqlGenerationGroups(records);
        yield* generations.claim(generation('Ready'));

        const joined = yield* groups.start(generation('Ready').ref, emptyGroup(), repeatJoining(emptyGroup()));

        const members = yield* groups.members(emptyGroup().ref);
        const page = yield* generations.listAll({});
        assert.deepStrictEqual(Option.getOrUndefined(joined), emptyGroup().requestId);
        assert.deepStrictEqual(Array.map(members, Struct.get('requestId')), [generation('Ready').requestId, repeatJoining(emptyGroup()).requestId]);
        assert.deepStrictEqual(Array.map(page.items, Struct.get('requestId')), [emptyGroup().requestId]);
      });
    },
    WORKERD_TIMEOUT,
  );

  it.effect(
    'keeps a snapshot collection and its snapshots in D1 across a restart of the Worker',
    () => {
      return Effect.gen(function* () {
        const restart = yield* restartableD1;

        yield* Effect.scoped(
          Effect.gen(function* () {
            const binding = yield* restart;
            const database = yield* openD1Database(binding);
            yield* database.migrator.migrate;
            const collections = new SqlSnapshotCollections(userRecords(database, OWNER));
            yield* collections.create(SUMMER_ID, 'Summer streets', FAVORITED);

            yield* collections.add(
              {
                collectionId: SUMMER_ID,
                snapshot: ADA,
              },
              FAVORITED,
            );
          }),
        );

        const found = yield* Effect.scoped(
          Effect.gen(function* () {
            const binding = yield* restart;
            const database = yield* openD1Database(binding);
            const collections = new SqlSnapshotCollections(userRecords(database, OWNER));

            return yield* collections.members(SUMMER_ID, MAX_LISTED_COLLECTION_MEMBERS);
          }),
        );

        const named = Option.map(found, ({ collection, members }) => {
          return [
            collection.name,
            Array.map(members, (member) => {
              return member.snapshot.id;
            }),
          ];
        });

        assert.deepStrictEqual(named, Option.some(['Summer streets', [ADA.id]]));
      });
    },
    WORKERD_TIMEOUT,
  );
});
