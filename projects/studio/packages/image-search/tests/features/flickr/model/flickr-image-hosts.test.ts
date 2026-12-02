import { assert, describe, it } from '@effect/vitest';

import { FLICKR_IMAGE_HOSTS, isFlickrImageUrl } from '#src/features/flickr/model/flickr-image-hosts.ts';

describe('Flickr image hosts', () => {
  it('lists Flickr’s static image host', () => {
    assert.deepStrictEqual(FLICKR_IMAGE_HOSTS, ['live.staticflickr.com']);
  });

  it.each([
    {
      allowed: true,
      url: 'https://live.staticflickr.com/65535/1_abc_m.jpg',
    },
    {
      allowed: false,
      url: 'http://live.staticflickr.com/65535/1_abc_m.jpg',
    },
    {
      allowed: false,
      url: 'https://live.staticflickr.com:8443/1.jpg',
    },
    {
      allowed: false,
      url: 'https://user:secret@live.staticflickr.com/1.jpg',
    },
    {
      allowed: false,
      url: 'https://farm1.staticflickr.com/1.jpg',
    },
    {
      allowed: false,
      url: 'https://live.staticflickr.com.evil.example/1.jpg',
    },
    {
      allowed: false,
      url: 'not an address',
    },
  ])('allows $url: $allowed', ({ allowed, url }) => {
    assert.strictEqual(isFlickrImageUrl(url), allowed);
  });
});
