import { assert, describe, it } from '@effect/vitest';

import { COMMONS_IMAGE_HOSTS, FLICKR_IMAGE_HOSTS, isCommonsImageUrl, isFlickrImageUrl, isOpenverseImageUrl, OPENVERSE_IMAGE_HOSTS } from '#src/shared/model/snapshot-download-hosts.ts';

describe('The providers\' image hosts', () => {
  it('lists the hosts each provider serves images from', () => {
    assert.deepStrictEqual([COMMONS_IMAGE_HOSTS, FLICKR_IMAGE_HOSTS, OPENVERSE_IMAGE_HOSTS], [['thumb.wikimedia.org', 'upload.wikimedia.org'], ['live.staticflickr.com'], ['api.openverse.org']]);
  });

  it('allows an address only on its own provider\'s hosts', () => {
    assert.deepStrictEqual(
      [isCommonsImageUrl('https://upload.wikimedia.org/a.jpg'), isCommonsImageUrl('https://api.openverse.org/a.jpg'), isOpenverseImageUrl('https://api.openverse.org/v1/images/1/thumb/'), isOpenverseImageUrl('https://live.staticflickr.com/1.jpg')],
      [true, false, true, false],
    );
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
