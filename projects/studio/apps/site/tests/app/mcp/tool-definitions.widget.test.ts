import { assert, describe, it } from '@effect/vitest';
import { Effect } from 'effect';

import { toolContract } from '#tests/helpers/tool-contracts.ts';
import type { ToolName } from '#tests/helpers/tool-success.ts';

/**
 * What a tool declares to link the widget resource that shows its result.
 */
const WIDGET_LINK = {
  ui: {
    resourceUri: 'ui://studio/widget-v4.html',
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
    name: 'compose_read',
  },
  {
    name: 'compose_draft_state',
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

  it.effect('links the attachment tool to the widget and limits its caller to the widget', () => {
    return Effect.gen(function* () {
      const attachment = yield* contractOf('compose_attach_image');

      assert.deepStrictEqual(attachment._meta, {
        ui: {
          ...WIDGET_LINK.ui,
          visibility: ['app'],
        },
      });
    });
  });
});
