import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { Array, Effect, FileSystem, Function, Option, Path, pipe, String } from 'effect';

import { Springs } from '#src/shared/ui/motion/springs.ts';

/**
 * A rule of a stylesheet, as its selector and its declarations.
 */
const RULE_PATTERN = /([^{}]+)\{([^{}]*)\}/gu;

/**
 * A comment of a stylesheet.
 */
const COMMENT_PATTERN = /\/\*[\s\S]*?\*\//gu;

/**
 * The source folders whose stylesheets hold every surface's motion: the UI kit's and the Site's.
 */
const sourceFolders = Effect.gen(function* () {
  const path = yield* Path.Path;

  return [path.join(import.meta.dirname, '../../../../src'), path.join(import.meta.dirname, '../../../../../../apps/site/src')];
});

/**
 * The text of every CSS module file below the source folders, with its comments left out, each with its path.
 */
const stylesheets = Effect.gen(function* () {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  const folders = yield* sourceFolders;

  const files = yield* Effect.forEach(
    folders,
    (folder) => {
      return Effect.map(
        fileSystem.readDirectory(folder, {
          recursive: true,
        }),
        (entries) => {
          return pipe(
            entries,
            Array.filter(String.endsWith('.module.css')),
            Array.map((entry) => {
              return path.join(folder, entry);
            }),
          );
        },
      );
    },
    {
      concurrency: 'unbounded',
    },
  );

  return yield* Effect.forEach(
    Array.flatten(files),
    (file) => {
      return Effect.map(fileSystem.readFileString(file), (css) => {
        return {
          css: pipe(css, String.replaceAll(COMMENT_PATTERN, '')),
          path: file,
        };
      });
    },
    {
      concurrency: 'unbounded',
    },
  );
});

/**
 * Every rule that styles an ending state (`[data-ending-style]`) and the transition it sets, each as its stylesheet,
 * its selector and its declarations.
 */
const endingStateRules = Effect.map(
  stylesheets,
  Array.flatMap((sheet) => {
    return pipe(
      sheet.css,
      String.matchAll(RULE_PATTERN),
      Array.fromIterable,
      Array.map((match) => {
        return {
          declarations: Option.getOrElse(Array.get(match, 2), Function.constant('')),
          path: sheet.path,
          selector: pipe(Option.getOrElse(Array.get(match, 1), Function.constant('')), String.trim),
        };
      }),
      Array.filter((rule) => {
        return pipe(rule.selector, String.includes('data-ending-style')) && pipe(rule.declarations, String.includes('transition'));
      }),
    );
  }),
);

layer(NodeServices.layer)('Leave motion', (it) => {
  it.effect('finds the ending states of the Studio to check', () => {
    return Effect.gen(function* () {
      const rules = yield* endingStateRules;

      assert.isAbove(rules.length, 0);
    });
  });

  it.effect('closes every surface on the leave timing rather than on a spring', () => {
    return Effect.gen(function* () {
      const rules = yield* endingStateRules;

      const onSprings = pipe(
        rules,
        Array.filter((rule) => {
          return pipe(rule.declarations, String.includes('--spring-'));
        }),
        Array.map((rule) => {
          return `${rule.path}: ${rule.selector}`;
        }),
      );

      assert.deepStrictEqual(onSprings, []);
    });
  });

  it.effect('runs the leave timing faster than every spring it follows', () => {
    return Effect.sync(() => {
      const springs = [Springs.timing('snappy'), Springs.timing('bouncy'), Springs.timing('smooth')];

      assert.isTrue(
        Array.every(springs, (spring) => {
          return Springs.LEAVE.duration < spring.duration;
        }),
      );
    });
  });

  it.effect('sets the CSS leave timing to the timing the motion of the components runs on', () => {
    return Effect.gen(function* () {
      const fileSystem = yield* FileSystem.FileSystem;
      const path = yield* Path.Path;
      const tokens = yield* fileSystem.readFileString(path.join(import.meta.dirname, '../../../../src/shared/ui/styles/tokens.module.css'));

      assert.deepStrictEqual(/--motion-leave:\s*([^;]+);/u.exec(tokens)?.[1], `${Springs.LEAVE.duration}ms ${Springs.LEAVE.easing}`);
    });
  });
});
