// @vitest-environment happy-dom
import { assert, describe, it } from '@effect/vitest';
import { renderScoped, settled } from '@studio/test-kit/component-views.ts';
import { Array, Effect, Option } from 'effect';
import { createElement } from 'remix/component';

import type { PromptLayoutRow } from '#src/features/drafts/model/flux-prompt-layout.ts';
import { LayoutElementIdSchema } from '#src/features/drafts/model/layout-element-id.ts';
import type { ResultInfoSchema } from '#src/features/results/model/result-views.ts';
import { ResultDetails } from '#src/features/results/ui/result-details/result-details.remix.tsx';
import { resultInfoQuery } from '#src/shared/rpc/client/studio-queries.ts';
import { generationRef } from '#tests/helpers/addresses.ts';
import { finishedResult } from '#tests/helpers/page-views.ts';
import { OUTFIT_REFERENCE, PERSON_REFERENCE, RESULT_REFERENCES, SCENE_REFERENCE } from '#tests/helpers/result-references.ts';
import { stubStudioWorker } from '#tests/helpers/worker-rpc-stub.ts';

/**
 * The Worker behind the details' Studio RPCs.
 */
const WORKER = stubStudioWorker();

/**
 * The generation whose details the suite shows.
 */
const ADDRESS = generationRef('draft', 'result');

/**
 * The layout row that places the jacket of the outfit reference on the person.
 */
const OUTFIT_ROW: PromptLayoutRow = {
  desc: 'The jacket from <ref_image_2> on the person',
  from: 'ref_image_2',
  id: LayoutElementIdSchema.make('jacket_1'),
  srcBbox: [100, 200, 600, 800],
  tgtBbox: [250, 100, 750, 600],
};

/**
 * Details of a generation that cites its scene, person and outfit in its prompt and places the outfit with a box.
 */
const CITING_RESULT: typeof ResultInfoSchema.Type = {
  ...finishedResult(ADDRESS),
  height: 2000,
  layout: [OUTFIT_ROW],
  prompt: {
    source: 'submitted',
    text: 'Edit <ref_image_0> so ref_image_1 wears <ref_image_2>. Place <jacket_1> on <hair_1>.',
  },
  references: RESULT_REFERENCES,
  width: 1000,
};

/**
 * Shows the details of a generation, seeded with what the server loaded, once they have rendered.
 */
const shownDetails = Effect.fn('shownDetails')(function* (info: typeof ResultInfoSchema.Type) {
  WORKER.serve({});

  const view = yield* renderScoped(
    createElement(ResultDetails, {
      address: ADDRESS,
      hydration: resultInfoQuery.seed(ADDRESS, info),
    }),
  );

  yield* settled(() => {
    return view.$('#download') !== null;
  });

  return view;
});

/**
 * The text of each element, in document order.
 */
const textsOf = (elements: Iterable<Element>) => {
  return Array.map(Array.fromIterable(elements), (element) => {
    return element.textContent;
  });
};

/**
 * The values of the given attributes of an element, in order.
 */
const attributesOf = (element: Element | null | undefined, names: readonly string[]) => {
  return Array.map(names, (name) => {
    return element?.getAttribute(name);
  });
};

describe('Image details references', () => {
  it.live('draws every reference a prompt cites as a chip of its label in place of its tag', () => {
    return Effect.gen(function* () {
      const view = yield* shownDetails(CITING_RESULT);

      const prompt = view.$('#prompt-title')?.parentElement?.querySelector('pre');

      assert.strictEqual(prompt?.textContent, 'Edit Scene so Person wears outfit. Place 1jacket_1 on <hair_1>.');
      assert.deepStrictEqual(textsOf(prompt?.querySelectorAll('[data-tag]') ?? []), ['Scene', 'Person', 'outfit']);
    });
  });

  it.live('draws every layout row a prompt cites as a numbered chip that links to the row in the layout section', () => {
    return Effect.gen(function* () {
      const view = yield* shownDetails(CITING_RESULT);

      const chip = view.$('#prompt-title')?.parentElement?.querySelector('a[data-box]');

      assert.deepStrictEqual(attributesOf(chip, ['data-box', 'href']), ['jacket_1', '#layout-jacket_1']);
      assert.strictEqual(chip?.textContent, '1jacket_1');
      assert.strictEqual(view.$('#layout-jacket_1')?.closest('section')?.getAttribute('aria-labelledby'), 'layout-title');
    });
  });

  it.live('shows the references in a grid, each with a labelled download of its original', () => {
    return Effect.gen(function* () {
      const view = yield* shownDetails(CITING_RESULT);

      const downloads = Array.map(Array.fromIterable(view.$$('[aria-labelledby="references-title"] a[download]')), (link) => {
        return attributesOf(link, ['aria-label', 'href']);
      });

      assert.deepStrictEqual(downloads, [
        ['Download the original Scene image', SCENE_REFERENCE.downloadUrl],
        ['Download the original Person image', PERSON_REFERENCE.downloadUrl],
        ['Download the original outfit image', OUTFIT_REFERENCE.downloadUrl],
      ]);
    });
  });

  it.live('draws each layout box where it lands on the image, numbered like its row', () => {
    return Effect.gen(function* () {
      const view = yield* shownDetails(CITING_RESULT);

      const marks = Array.fromIterable(view.$$('[aria-labelledby="layout-title"] figure [aria-hidden] > span'));

      const placements = Array.map(marks, (mark) => {
        return Array.map(['left', 'top', 'width', 'height'], (side) => {
          return mark.style.getPropertyValue(side);
        });
      });

      assert.deepStrictEqual(placements, [
        ['10%', '25%', '50%', '50%'],
        ['10%', '25%', '', ''],
      ]);
      assert.deepStrictEqual(textsOf(marks), ['', '1']);
    });
  });

  it.live('lists each layout row with its number, its description, and its id and source reference below it', () => {
    return Effect.gen(function* () {
      const view = yield* shownDetails(CITING_RESULT);

      const row = view.$('[aria-labelledby="layout-title"] li');

      const paragraphs = Array.fromIterable(row?.querySelectorAll('p') ?? []);

      const meta = Option.map(Array.get(paragraphs, 1), (paragraph) => {
        return textsOf(paragraph.children);
      });

      assert.strictEqual(row?.querySelector(':scope > span')?.textContent, '1');
      assert.deepStrictEqual(textsOf(Array.take(paragraphs, 1)), ['The jacket from outfit on the person']);
      assert.deepStrictEqual(meta, Option.some(['jacket_1', 'From outfit']));
    });
  });

  it.live('places the references and the layout below the prompt', () => {
    return Effect.gen(function* () {
      const view = yield* shownDetails(CITING_RESULT);

      const sections = Array.map(Array.fromIterable(view.$$('section[aria-labelledby]')), (section) => {
        return section.getAttribute('aria-labelledby');
      });

      assert.deepStrictEqual(sections, ['result-facts-title', 'prompt-title', 'references-title', 'layout-title']);
    });
  });

  it.live('shows neither references nor layout for a generation without them', () => {
    return Effect.gen(function* () {
      const view = yield* shownDetails(finishedResult(ADDRESS));

      assert.isNull(view.$('#references-title'));
      assert.isNull(view.$('#layout-title'));
    });
  });
});
