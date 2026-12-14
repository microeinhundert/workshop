import { assert, describe, it } from '@effect/vitest';
import { Effect } from 'effect';

import { toolContract } from '#tests/helpers/tool-contracts.ts';
import type { ToolName } from '#tests/helpers/tool-success.ts';

/**
 * What a tool declares to link the widget resource that shows its result.
 */
const WIDGET_LINK = {
  ui: {
    resourceUri: 'ui://studio/widget-v6.html',
  },
};

/**
 * The tools whose answer is a draft that the widget shows as a card, beside the app-only attachment tool.
 */
const DRAFT_TOOLS: readonly {
  readonly name: ToolName;
}[] = [
  {
    name: 'compose_create',
  },
  {
    name: 'compose_show_draft',
  },
  {
    name: 'compose_attach_image_url',
  },
  {
    name: 'compose_attach_snapshot',
  },
  {
    name: 'compose_request_reference',
  },
];

/**
 * The tools whose answer is a generation or a generation group that the widget shows as a result card.
 */
const RESULT_TOOLS: readonly {
  readonly name: ToolName;
}[] = [
  {
    name: 'compose_result',
  },
  {
    name: 'compose_poll',
  },
  {
    name: 'compose_group_status',
  },
  {
    name: 'compose_poll_group',
  },
];

/**
 * Published contract of the named tool; a tool the Studio does not publish fails the test.
 */
const contractOf = (name: ToolName) => {
  return Effect.flatMap(toolContract(name), Effect.fromOption);
};

describe('Widget links of the tool contracts', () => {
  it.effect('directs Walk through to the native questionnaire when reading stages and saving answers', () => {
    return Effect.gen(function* () {
      const catalog = yield* contractOf('compose_stage_catalog');
      const update = yield* contractOf('compose_update');

      assert.include(catalog.description ?? '', 'native questionnaire');
      assert.include(update.description ?? '', 'native questionnaire');
    });
  });

  it.effect.each<{
    readonly name: ToolName;
  }>([
    {
      name: 'compose_draft_state',
    },
    {
      name: 'compose_read',
    },
    {
      name: 'compose_stage_catalog',
    },
    {
      name: 'compose_update',
    },
    {
      name: 'compose_remove_reference',
    },
  ])('leaves Walk through questions in chat during $name', ({ name }) => {
    return Effect.gen(function* () {
      const tool = yield* contractOf(name);

      assert.isUndefined(tool._meta?.ui);
    });
  });

  it.effect.each(DRAFT_TOOLS)('links $name to the widget resource that shows its draft', ({ name }) => {
    return Effect.gen(function* () {
      const tool = yield* contractOf(name);

      assert.deepStrictEqual(tool._meta, WIDGET_LINK);
    });
  });

  it.effect.each(RESULT_TOOLS)('links $name to the widget resource that shows its result card', ({ name }) => {
    return Effect.gen(function* () {
      const tool = yield* contractOf(name);

      assert.deepStrictEqual(tool._meta, WIDGET_LINK);
    });
  });

  it.effect('links snapshot_preview to the widget resource that shows its snapshot card', () => {
    return Effect.gen(function* () {
      const tool = yield* contractOf('snapshot_preview');

      assert.deepStrictEqual(tool._meta, WIDGET_LINK);
    });
  });

  it.effect.each<{
    readonly name: ToolName;
  }>([
    {
      name: 'compose_attach_image',
    },
    {
      name: 'compose_choose_mode',
    },
  ])('lets only the widget call $name', ({ name }) => {
    return Effect.gen(function* () {
      const tool = yield* contractOf(name);

      assert.deepStrictEqual(tool._meta, {
        ui: {
          ...WIDGET_LINK.ui,
          visibility: ['app'],
        },
      });
    });
  });
});
