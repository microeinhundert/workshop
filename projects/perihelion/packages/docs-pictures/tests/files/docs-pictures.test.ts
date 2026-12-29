import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { StageView } from '@microeinhundert/perihelion-remote-control/stage-terms';
import { Array, Effect, FileSystem, Function, Option, Order, Path, pipe, Record, Schema, String, Struct } from 'effect';

import { capturedAs } from '#src/features/recipes/model/recipe.ts';
import { RECIPES } from '#src/features/recipes/model/recipes.ts';
import { projectFolders } from '#src/features/take/api/project-folders.ts';
import { requestBodies } from '#src/features/take/lib/recipe-requests.ts';
import { pictureFile } from '#src/features/take/model/picture-file.ts';

/**
 * Reads the channels a page says beside a picture, which it writes as the members of an object.
 */
const decodeFields = Schema.decodeEffect(Schema.fromJsonString(Schema.JsonObject));

/**
 * The pictures of the looks of one head on their page, each with the channels the page says it shows.
 */
const looksOf = (page: string) => {
  return pipe(
    String.matchAll(page, /<Look name="(?<name>head-[^"]+)"[^>]*? fields='(?<fields>[^']+)'>/gu),
    Array.fromIterable,
    Array.map(({ groups }) => {
      return {
        fields: `{${groups?.fields}}`,
        name: `${groups?.name}`,
      };
    }),
  );
};

/**
 * The channels the picture of a look sets, by their names.
 */
const channelsOf = (name: string) => {
  return pipe(
    Record.get(RECIPES, name),
    Option.filter((recipe) => {
      return recipe.kind === 'stage';
    }),
    Option.flatMap(({ requests }) => {
      return Array.head(requests);
    }),
    Option.flatMap(({ parameters }) => {
      return Option.fromUndefinedOr(parameters);
    }),
    Option.getOrElse(Function.constant<Schema.JsonObject>({})),
  );
};

layer(NodeServices.layer)('The pictures of the docs', (it) => {
  it.effect('have a recipe each, and each recipe has its picture', () => {
    return Effect.gen(function* () {
      const fileSystem = yield* FileSystem.FileSystem;
      const { pictures } = yield* projectFolders;
      const files = yield* fileSystem.readDirectory(pictures);

      const expected = Array.map(Record.toEntries(RECIPES), ([name, recipe]) => {
        return pictureFile(name, recipe);
      });

      assert.deepStrictEqual(Array.sort(files, Order.String), Array.sort(expected, Order.String));
    });
  });

  it('that are cut are cut from a picture of the stage', () => {
    const astray = Record.filter(RECIPES, (recipe, name) => {
      return RECIPES[capturedAs(name, recipe)]?.kind === 'cut';
    });

    assert.deepStrictEqual(Record.keys(astray), []);
    assert.isTrue(
      Array.every(Record.toEntries(RECIPES), ([name, recipe]) => {
        return Record.has(RECIPES, capturedAs(name, recipe));
      }),
    );
  });

  it('named for a View show that View', () => {
    const others = Array.filter(StageView.literals, (view) => {
      const recipe = RECIPES[`view-${view}`];

      return recipe?.kind !== 'stage' || recipe.view !== view;
    });

    assert.deepStrictEqual(others, []);
  });

  it.effect('are taken of a stage that is sent examples the docs have', () => {
    return Effect.gen(function* () {
      const folders = yield* projectFolders;

      const requests = Array.flatMap(Record.values(RECIPES), (recipe) => {
        if (recipe.kind !== 'stage') {
          return [];
        }

        return recipe.requests;
      });

      const bodies = yield* requestBodies(folders, requests);

      assert.strictEqual(bodies.length, requests.length);
    });
  });

  it.effect('show, of one head, the channels their page says beside them', () => {
    return Effect.gen(function* () {
      const fileSystem = yield* FileSystem.FileSystem;
      const path = yield* Path.Path;
      const { examples } = yield* projectFolders;
      const page = yield* fileSystem.readFileString(path.join(examples, '../content/docs/(guides)/lights/beams.mdx'));
      const looks = looksOf(page);

      const said = yield* Effect.forEach(
        looks,
        ({ fields }) => {
          return decodeFields(fields);
        },
        {
          concurrency: 4,
        },
      );

      const shown = Array.map(Array.zip(looks, said), ([{ name }, channels]) => {
        return Struct.pick(channelsOf(name), Struct.keys(channels));
      });

      // The open beam's own channel is the example's.
      assert.deepStrictEqual(Array.drop(shown, 1), Array.drop(said, 1));
      assert.strictEqual(looks.length, 8);
    });
  });
});
