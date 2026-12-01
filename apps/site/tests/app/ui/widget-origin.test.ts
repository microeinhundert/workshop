// @vitest-environment happy-dom

import { assert, describe, it } from '@effect/vitest';
import { Option } from 'effect';

import { widgetHtml } from '#src/app/mcp/widget-html.ts';
import { documentOrigin, pinnedOrigin } from '#src/app/ui/widget-origin.ts';
import { STUDIO_ORIGIN } from '#src/shared/model/studio-origin.ts';

/**
 * The document a browser parses from an HTML text.
 */
const parsed = (html: string) => {
  return new DOMParser().parseFromString(html, 'text/html');
};

/**
 * A document whose head holds the given markup.
 */
const documentWith = (head: string) => {
  return parsed(`<!doctype html><html><head>${head}</head><body></body></html>`);
};

describe('Widget origin', () => {
  it('is the origin the server wrote into the document', () => {
    assert.strictEqual(pinnedOrigin(Option.some('https://studio.example.org')), 'https://studio.example.org');
  });

  it('is the Studio origin for a document that names none', () => {
    assert.strictEqual(pinnedOrigin(Option.none()), STUDIO_ORIGIN);
  });

  it('is the Studio origin for a document that names something that is no https origin', () => {
    assert.strictEqual(pinnedOrigin(Option.some('http://studio.example.org/path')), STUDIO_ORIGIN);
  });

  it.each([
    {
      written: 'https://Studio.example.org',
    },
    {
      written: 'https://studio.example.org:443',
    },
  ])('is the Studio origin for $written, which no parsed link origin equals', ({ written }) => {
    assert.strictEqual(pinnedOrigin(Option.some(written)), STUDIO_ORIGIN);
  });

  describe('read from a document', () => {
    it('is the origin of the served studio-origin meta element', () => {
      assert.strictEqual(documentOrigin(documentWith('<meta name="studio-origin" content="https://studio.example.org">')), 'https://studio.example.org');
    });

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

    it('is the Studio origin for a document without the meta element', () => {
      assert.strictEqual(documentOrigin(documentWith('<meta name="other" content="https://studio.example.org">')), STUDIO_ORIGIN);
    });

    it('is the Studio origin for a meta element without content', () => {
      assert.strictEqual(documentOrigin(documentWith('<meta name="studio-origin">')), STUDIO_ORIGIN);
    });

    it('is the Studio origin for a meta element that names no https origin', () => {
      assert.strictEqual(documentOrigin(documentWith('<meta name="studio-origin" content="http://studio.example.org">')), STUDIO_ORIGIN);
    });
  });
});
