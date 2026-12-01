// @vitest-environment happy-dom

import { assert, describe, it } from '@effect/vitest';

import { widgetHtml } from '#src/app/mcp/widget-html.ts';
import { documentOrigin } from '#src/app/ui/widget-origin.ts';
import { STUDIO_ORIGIN } from '#src/shared/model/studio-origin.ts';

/**
 * The document a browser parses from an HTML text.
 */
const parsed = (html: string) => {
  return new DOMParser().parseFromString(html, 'text/html');
};

describe('Widget origin of a document', () => {
  it('is the origin the server wrote into the HTML of the widget it served', () => {
    const html = widgetHtml(
      {
        script: '',
        stylesheet: '',
      },
      'https://studio.example.org',
    );

    assert.strictEqual(documentOrigin(parsed(html)), 'https://studio.example.org');
  });

  it('is the Studio origin for a document without the studio-origin meta element', () => {
    assert.strictEqual(documentOrigin(parsed('<!DOCTYPE html><html><head></head><body></body></html>')), STUDIO_ORIGIN);
  });
});
