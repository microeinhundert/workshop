import { assert, describe, it } from '@effect/vitest';
import { unindent } from '@microeinhundert/effect-kit';
import { HashMap } from 'effect';

import { changedLinesIn } from '#src/features/comments/model/changed-lines.ts';

describe('Changed lines', () => {
  it('reads the lines each file has gained or changed, of a file whose name holds a space or a letter beyond ASCII too', () => {
    const diff = unindent`
      diff --git a/Source/Bars.h b/Source/Bars.h
      index 1..2 100644
      --- a/Source/Bars.h
      +++ b/Source/Bars.h
      @@ -3 +3,2 @@ namespace Perihelion
      -constexpr int32 Bars = 4;
      +constexpr int32 Bars = 8;
      +constexpr int32 Beats = 4;
      @@ -10,0 +12 @@
      +constexpr int32 Acts = 6;
      diff --git a/Source/Größe Alt.h b/Source/Größe Alt.h
      --- a/Source/Größe Alt.h\t
      +++ b/Source/Größe Alt.h\t
      @@ -0,0 +1,3 @@
      +one
      +two
      +three
    `;

    assert.deepStrictEqual(
      changedLinesIn(diff),
      HashMap.make(
        [
          'Source/Bars.h',
          [
            {
              first: 3,
              last: 4,
            },
            {
              first: 12,
              last: 12,
            },
          ],
        ],
        [
          'Source/Größe Alt.h',
          [
            {
              first: 1,
              last: 3,
            },
          ],
        ],
      ),
    );
  });

  it('reads no change where lines only went, and takes no line of the text itself for the head of a file or a change', () => {
    const diff = unindent`
      --- a/Source/Bars.h
      +++ b/Source/Bars.h
      @@ -4,2 +3,0 @@
      -one
      -two
      @@ -9 +7,2 @@
      --- a/Source/Old.h
      \\ No newline at end of file
      +@@ -1 +1 @@
      +++ b/Source/New.h
      @@ -20 +19 @@
      -old
      +new
    `;

    assert.deepStrictEqual(
      changedLinesIn(diff),
      HashMap.make([
        'Source/Bars.h',
        [
          {
            first: 7,
            last: 8,
          },
          {
            first: 19,
            last: 19,
          },
        ],
      ]),
    );
  });

  it('gives the lines of a file whose name git quotes to that name as git quotes it, and to no other file', () => {
    const diff = unindent`
      diff --git a/Source/Bars.h b/Source/Bars.h
      --- a/Source/Bars.h
      +++ b/Source/Bars.h
      @@ -3 +3 @@
      -one
      +two
      diff --git "a/Source/A\\"B.h" "b/Source/A\\"B.h"
      --- "a/Source/A\\"B.h"
      +++ "b/Source/A\\"B.h"
      @@ -9,0 +10 @@
      +three
    `;

    assert.deepStrictEqual(
      changedLinesIn(diff),
      HashMap.make(
        [
          'Source/Bars.h',
          [
            {
              first: 3,
              last: 3,
            },
          ],
        ],
        [
          '"b/Source/A\\"B.h"',
          [
            {
              first: 10,
              last: 10,
            },
          ],
        ],
      ),
    );
  });
});
