import { assert, describe, it } from '@effect/vitest';
import { Array, Option } from 'effect';

import { normalizePath, resolveFrom } from '#src/features/invocation/model/path-resolution.ts';

describe('Path resolution', () => {
  it('drops empty and `.` segments, climbs one folder for `..`, and stays at the root', () => {
    const paths = ['/', '//', '/.', '/..', '/../..', '/srv', '/srv/', '/srv//app', '/srv/./app/.', '/srv/../app', '/srv/app/..', '/srv/app/../../..', '/../srv', '/srv/.hidden/..x/x..', '/srv/...', 'srv/app', ''];

    assert.deepStrictEqual(Array.map(paths, normalizePath), ['/', '/', '/', '/', '/', '/srv', '/srv', '/srv/app', '/srv/app', '/app', '/srv', '/', '/srv', '/srv/.hidden/..x/x..', '/srv/...', '/srv/app', '/']);
  });

  it('takes an absolute path alone and a relative one from the folder, where it is known', () => {
    assert.deepStrictEqual(resolveFrom(Option.some('/work/repo'), '../other'), Option.some('/work/other'));
    assert.deepStrictEqual(resolveFrom(Option.some('/work/repo'), '/srv/'), Option.some('/srv'));
    assert.deepStrictEqual(resolveFrom(Option.none(), '/srv'), Option.some('/srv'));
    assert.deepStrictEqual(resolveFrom(Option.none(), 'app'), Option.none());
  });

  it('climbs out of what a path went down into after its first `..`, and then out of the folder before it', () => {
    const paths = ['/srv/app/../lib/../x', '/srv/app/../lib/../../x', '/srv/../a/b/../../../../c', '/a/b/../c/d/..'];

    assert.deepStrictEqual(Array.map(paths, normalizePath), ['/srv/x', '/x', '/c', '/a/c']);
  });
});
