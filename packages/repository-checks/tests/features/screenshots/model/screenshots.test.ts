import { assert, describe, it } from '@effect/vitest';
import { Option } from 'effect';

import { pairPage } from '#src/features/screenshots/model/screenshots.ts';

describe('pairPage', () => {
  it('shows the picture before first, and says where a side has none', () => {
    const both = pairPage({
      after: Option.some('QUZURVI='),
      before: Option.some('QkVGT1JF'),
      subject: 'landing',
    });

    const fresh = pairPage({
      after: Option.some('QUZURVI='),
      before: Option.none(),
      subject: 'landing',
    });

    assert.include(both, '<figcaption>Before</figcaption><img alt="Before" src="data:image/webp;base64,QkVGT1JF"></figure><figure><figcaption>After</figcaption><img alt="After" src="data:image/webp;base64,QUZURVI=">');
    assert.include(fresh, '<figcaption>Before</figcaption><p>No screenshot</p></figure>');
  });
});
