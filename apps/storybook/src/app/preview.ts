import addonA11y from '@storybook/addon-a11y';
import addonDocs from '@storybook/addon-docs';
import { type Decorator, definePreview as defineStorybookPreview } from '@storybook/react-vite';
import { Effect, Option, Record } from 'effect';

import { emulateInStylesheets } from '#src/shared/lib/media-emulation.ts';
import { mountedStyles } from '#src/shared/lib/mounted-styles.ts';
import { emulateInBrowser, inTestBrowser } from '#src/shared/lib/test-browser.ts';
import { decodeFeatures, featuresOf, SYSTEM_FEATURES } from '#src/shared/model/media-features.ts';
import { DocsPage } from '#src/shared/ui/docs-page.tsx';

/**
 * A size of a contributor's window, in CSS pixels.
 */
interface WindowSize {
  readonly height: number;
  /**
   * What the toolbar calls it.
   */
  readonly name: string;
  readonly width: number;
}

/**
 * What a contributor's stories have of their own.
 */
interface ContributorPreview {
  /**
   * The colour its parts stand on, as a CSS colour.
   */
  readonly ground: string;
  /**
   * The contributor's stylesheet as text, imported with `?inline`: it is in the page only while one of the
   * contributor's stories is, so it never reaches those of another project.
   */
  readonly styles: string;
  /**
   * `['autodocs']`, which gives every part a docs page. Storybook reads it from the text of the contributor's
   * `.storybook/preview.ts`, so the shell cannot say it for all.
   */
  readonly tags: readonly string[];
  /**
   * The window sizes its parts are looked at in, by the key a story's `globals.viewport.value` names.
   */
  readonly windows: {
    readonly [key: string]: WindowSize;
  };
}

/**
 * The toolbar's menu for one media feature: as the reader's machine has it, or on.
 */
const featureMenu = (title: string, icon: 'contrast' | 'stop', on: string) => {
  return {
    description: title,
    toolbar: {
      dynamicTitle: true,
      icon,
      items: [
        {
          title: `${title}: system`,
          value: 'system',
        },
        {
          title,
          value: on,
        },
      ],
      title,
    },
  };
};

/**
 * How high the frame of a story is on a docs page.
 */
const DOCS_STORY_HEIGHT = '14rem';

/**
 * The menus the toolbar gets.
 */
const GLOBAL_TYPES = {
  contrast: featureMenu('Higher contrast', 'contrast', 'more'),
  // Without a menu: a page cannot make its browser take the reader's own palette, so only the tests show it.
  forcedColors: {
    description: 'Forced colours',
  },
  motion: featureMenu('Reduced motion', 'stop', 'reduce'),
};

/**
 * A window size as Storybook's viewports have it.
 */
const viewportOf = ({ height, name, width }: WindowSize) => {
  return {
    name,
    styles: {
      height: `${height}px`,
      width: `${width}px`,
    },
  };
};

/**
 * Shows a story to a reader under the media features its globals name, whenever it is drawn: its stylesheets read so
 * before the story does, so one that reads what a token is worth reads the right one.
 */
const withMediaFeatures: Decorator = (story, { globals }) => {
  const features = Option.getOrElse(featuresOf(globals), () => {
    return SYSTEM_FEATURES;
  });

  if (!inTestBrowser()) {
    emulateInStylesheets(document, features);
  }

  return story();
};

/**
 * What a contributor's parts are looked at in: its window sizes and its ground.
 */
const parametersOf = ({ ground, windows }: ContributorPreview) => {
  return {
    backgrounds: {
      options: {
        ground: {
          name: 'Ground',
          value: ground,
        },
      },
    },
    docs: {
      page: DocsPage,
      story: {
        height: DOCS_STORY_HEIGHT,
        // Each story in a frame of its own: a contributor's stylesheet styles the whole document it is in.
        inline: false,
      },
    },
    viewport: {
      options: Record.map(windows, viewportOf),
    },
  };
};

/**
 * The preview of a contributor's Storybook, which its `.storybook/preview.ts` exports and its stories start from
 * (`preview.meta`): a docs page per part, the accessibility checks as failures, the contributor's window sizes and
 * ground in the toolbar, and the media features a story can be seen under. The one Storybook has one too, for the
 * toolbar and for a page without a story; every story brings that of its contributor along.
 */
export const definePreview = (contributor: ContributorPreview) => {
  return defineStorybookPreview({
    addons: [addonA11y(), addonDocs()],
    beforeEach: ({ globals }) => {
      return Effect.gen(function* () {
        if (inTestBrowser()) {
          // A global misspelt in a story fails its test; one in a reader's address counts for nothing.
          const features = yield* decodeFeatures(globals);

          yield* emulateInBrowser(features);
        }

        return mountedStyles(contributor.styles);
      }).pipe(Effect.runPromise);
    },
    decorators: [withMediaFeatures],
    globalTypes: GLOBAL_TYPES,
    initialGlobals: {
      ...SYSTEM_FEATURES,
      backgrounds: {
        value: 'ground',
      },
    },
    parameters: {
      ...parametersOf(contributor),
      a11y: {
        test: 'error',
      },
      // Without Storybook's own margin, which would stand round a contributor's window too.
      layout: 'fullscreen',
    },
    tags: [...contributor.tags],
  });
};
