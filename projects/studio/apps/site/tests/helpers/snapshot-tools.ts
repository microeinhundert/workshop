import type { LicenceKind } from '@microeinhundert/studio-image-search/shared/model/licence.ts';
import type { SnapshotDetail } from '@microeinhundert/studio-image-search/shared/model/snapshot-detail.ts';
import type { SnapshotProviderError } from '@microeinhundert/studio-image-search/shared/model/snapshot-failures.ts';
import { type ProviderPage, type ProviderSearch, SnapshotProviders } from '@microeinhundert/studio-image-search/shared/model/snapshot-provider.ts';
import type { Snapshot } from '@microeinhundert/studio-image-search/shared/model/snapshot.ts';
import { png } from '@microeinhundert/test-kit/features/images/lib/png-images.ts';
import { answerAlways } from '@microeinhundert/test-kit/shared/lib/scripted-operation.ts';
import { Array, DateTime, Effect, Layer, Option, pipe, String } from 'effect';

import { DEFAULT_SNAPSHOT_PREFERENCES } from '#src/features/snapshots/model/snapshot-choices.ts';
import { SnapshotCollectionIdSchema } from '#src/shared/model/identifiers.ts';
import { noPhotograph } from '#tests/helpers/scripted-snapshot-provider.ts';
import { commonsSnapshotDetail, commonsSnapshotTakenOn } from '#tests/helpers/snapshot-fixtures.ts';
import { type Studio, studio } from '#tests/helpers/studio-fixture.ts';

/**
 * What the scripted provider answers: the page each search returns, with the cursor of the page after it, and the detail
 * of every photograph it holds.
 */
interface ProviderScript {
  readonly details: readonly SnapshotDetail[];
  readonly search: (search: ProviderSearch) => Effect.Effect<ProviderPage, SnapshotProviderError>;
}

/**
 * The detail of the photograph the provider holds under an id, or the failure of a provider that holds none.
 */
const detailOf = (details: readonly SnapshotDetail[], id: SnapshotDetail['id']) => {
  return Effect.fromOption(
    Array.findFirst(details, (candidate) => {
      return candidate.id === id;
    }),
  ).pipe(
    Effect.mapError(() => {
      return noPhotograph(id);
    }),
  );
};

/**
 * The scripted provider as the only snapshot provider of the application.
 */
const providersOf = ({ details, search }: ProviderScript) => {
  return Layer.succeed(
    SnapshotProviders,
    SnapshotProviders.of({
      providers: [
        {
          detail: (id) => {
            return detailOf(details, id);
          },
          name: 'commons',
          search,
        },
      ],
    }),
  );
};

/**
 * The size of the large preview the provider serves, wider than any preview a model is shown.
 */
export const LARGE_PREVIEW = {
  height: 1500,
  width: 2000,
};

/**
 * The image served at an address: the large preview for a thumbnail address, the original for any other.
 */
const imageAt = (url: string) => {
  if (pipe(url, String.includes('/thumb/'))) {
    return png(LARGE_PREVIEW);
  }

  return png();
};

/**
 * Serves the images of the snapshots on the network of the test.
 */
const serveImages = (fixture: Studio) => {
  answerAlways(fixture.fetch, (input) => {
    return Promise.resolve(
      new Response(imageAt(new Request(input).url), {
        headers: {
          'content-type': 'image/png',
        },
      }),
    );
  });
};

/**
 * A fixture whose snapshot provider answers as scripted and whose file hosts serve images, with further replacements of the
 * application's services.
 */
export const snapshotToolStudio = Effect.fnUntraced(function* (script: ProviderScript, replacements: Layer.Layer<never> = Layer.empty) {
  const fixture = yield* studio({
    replacements: Layer.merge(providersOf(script), replacements),
  });

  serveImages(fixture);

  return fixture;
});

/**
 * A page that ends the results with the given candidates.
 */
export const lastPage = (candidates: readonly Snapshot[]): Effect.Effect<ProviderPage> => {
  return Effect.succeed({
    candidates,
    continuation: Option.none(),
  });
};

/**
 * A snapshot taken a month ago, which the capture window of any day holds.
 */
export const recentSnapshot = Effect.fnUntraced(function* (pageId: number, licence: LicenceKind = 'cc-by-sa') {
  const now = yield* DateTime.now;

  const date = DateTime.formatIsoDateUtc(
    DateTime.subtract(now, {
      days: 30,
    }),
  );

  return {
    ...commonsSnapshotTakenOn(pageId, date),
    licence: {
      kind: licence,
    },
  };
});

/**
 * Snapshots taken a month ago, one under each of the given licences, as commons:1 onward.
 */
export const recentSnapshots = (licences: readonly LicenceKind[]) => {
  return Effect.forEach(
    licences,
    (licence, index) => {
      return recentSnapshot(index + 1, licence);
    },
    {
      concurrency: 1,
    },
  );
};

/**
 * The detail of the photograph {@link commonsSnapshotDetail} describes, under the given licence.
 */
export const detailUnder = (pageId: number, licence: LicenceKind): SnapshotDetail => {
  return {
    ...commonsSnapshotDetail(pageId),
    licence: {
      kind: licence,
    },
    restrictions: [],
  };
};

/**
 * Makes a collection of the given name and puts the snapshots in it.
 */
export const saveCollection = Effect.fnUntraced(function* (fixture: Studio, name: string, snapshots: readonly Snapshot[]) {
  const client = yield* fixture.rpc();
  const id = SnapshotCollectionIdSchema.make(name);

  yield* client.CreateSnapshotCollection({
    id,
    name,
  });
  yield* Effect.forEach(
    snapshots,
    (snapshot) => {
      return client.AddToSnapshotCollection({
        collectionId: id,
        snapshot,
      });
    },
    {
      concurrency: 1,
    },
  );
});

/**
 * Saves the licence mode the signed-in user searches under, with every other search default left as it is.
 */
export const saveLicenceMode = Effect.fnUntraced(function* (fixture: Studio, licenceMode: 'commercial' | 'noncommercial') {
  const client = yield* fixture.rpc();

  yield* client.SaveSnapshotPreferences({
    ...DEFAULT_SNAPSHOT_PREFERENCES,
    licenceMode,
  });
});
