import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { firstRequest } from '@microeinhundert/test-kit/features/http/lib/fetch-stub.ts';
import { Array, Effect, flow, String } from 'effect';
import { Url } from 'effect/http';

import { biergartenFetch, CONFIGURED, firstBiergartenSnapshot, searchThrough } from '#tests/helpers/commons-search.ts';

/**
 * The Biergarten search with its first file's licence code and short name replaced.
 */
const licensedAs = (code: string, name: string) => {
  return flow(String.replace('"value": "cc-by-sa-3.0"', `"value": "${code}"`), String.replace('"value": "CC BY-SA 3.0"', `"value": "${name}"`));
};

layer(NodeServices.layer)('Commons provider licences', (it) => {
  it.effect.each<{
    readonly code: string;
    readonly kind: string;
    readonly name: string;
  }>([
    {
      code: 'cc-by-sa-4.0',
      kind: 'cc-by-sa',
      name: 'CC BY-SA 4.0',
    },
    {
      code: 'cc-by-4.0',
      kind: 'cc-by',
      name: 'CC BY 4.0',
    },
    {
      code: 'cc0',
      kind: 'cc0',
      name: 'CC0',
    },
    {
      code: 'cc0',
      kind: 'cc0',
      name: 'CC0 1.0 Universal',
    },
    {
      code: 'pd',
      kind: 'public-domain',
      name: 'Public domain',
    },
    {
      code: 'pd-old-100',
      kind: 'public-domain',
      name: 'Public domain',
    },
    {
      code: 'cc-by-nc-2.0',
      kind: 'cc-by-nc',
      name: 'CC BY-NC 2.0',
    },
    {
      code: 'cc-by-nc-sa-3.0-de',
      kind: 'cc-by-nc-sa',
      name: 'CC BY-NC-SA 3.0 de',
    },
    {
      code: 'cc-by-nd-4.0',
      kind: 'cc-by-nd',
      name: 'CC BY-ND 4.0',
    },
    {
      code: 'cc-by-nc-nd-4.0',
      kind: 'cc-by-nc-nd',
      name: 'CC BY-NC-ND 4.0',
    },
    {
      code: 'cc-by-sa-4.0',
      kind: 'cc-by-sa',
      name: 'CC-BY-SA-4.0',
    },
    {
      code: 'cc-by-sa-4.0',
      kind: 'unknown',
      name: 'CC BY 4.0',
    },
    {
      code: 'cc-by-sa-4.0',
      kind: 'unknown',
      name: 'Some Custom Licence',
    },
    {
      code: 'attribution',
      kind: 'unknown',
      name: 'CC BY-SA 4.0',
    },
  ])('classifies the code $code and the name $name as $kind', ({ code, kind, name }) => {
    return Effect.gen(function* () {
      const snapshot = yield* firstBiergartenSnapshot(licensedAs(code, name));

      assert.strictEqual(snapshot.licence.kind, kind);
    });
  });

  it.effect('classifies a file by its short name alone when it has no template code', () => {
    return Effect.gen(function* () {
      const snapshot = yield* firstBiergartenSnapshot(String.replace('"License": {', '"Licence": {'));

      assert.strictEqual(snapshot.licence.kind, 'cc-by-sa');
    });
  });

  it.effect('marks a file that states no licence as unknown, without a name or address', () => {
    return Effect.gen(function* () {
      const snapshot = yield* firstBiergartenSnapshot(flow(String.replace('"License": {', '"Licence": {'), String.replace('"LicenseShortName"', '"LicenceShortName"'), String.replace('"LicenseUrl"', '"LicenceUrl"')));

      assert.deepStrictEqual(snapshot.licence, {
        kind: 'unknown',
      });
    });
  });

  it.effect('asks Commons for the licence code, the categories and the description', () => {
    return Effect.gen(function* () {
      const fetch = yield* biergartenFetch(String.trim);

      yield* searchThrough(fetch, CONFIGURED);

      const url = yield* Effect.fromResult(Url.fromString(firstRequest(fetch).url));
      const fields = String.split(url.searchParams.get('iiextmetadatafilter') ?? '', '|');

      assert.deepStrictEqual(Array.intersection(fields, ['License', 'Categories', 'ImageDescription']).length, 3);
    });
  });
});
