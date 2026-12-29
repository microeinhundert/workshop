import { assert, describe, it } from '@effect/vitest';
import { Option } from 'effect';

import { picturePage } from '#src/shared/model/picture-page.ts';

describe('picturePage', () => {
  it('shows the pictures of a section in their order under its heading, and says where one is missing', () => {
    const page = picturePage('Landing', [
      {
        figures: [
          {
            caption: 'Before',
            picture: Option.none(),
          },
          {
            caption: 'After',
            picture: Option.some('QUZURVI='),
          },
        ],
        heading: 'On a phone',
      },
    ]);

    assert.include(page, '<h2>On a phone</h2><section><figure><figcaption>Before</figcaption><p>No picture</p></figure><figure><figcaption>After</figcaption><img alt="After" src="data:image/webp;base64,QUZURVI="></figure></section>');
  });

  it('shows a text as it is written, never as markup', () => {
    const page = picturePage('"<b>', [
      {
        figures: [
          {
            caption: '"><script>',
            picture: Option.some('QUZURVI='),
          },
        ],
        heading: 'A & <i>B</i>',
      },
    ]);

    assert.include(page, '<title>&quot;&lt;b&gt;</title>');
    assert.include(page, '<h2>A &amp; &lt;i&gt;B&lt;/i&gt;</h2>');
    assert.include(page, '<img alt="&quot;&gt;&lt;script&gt;"');
  });
});
