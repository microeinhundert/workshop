import addonA11y from '@storybook/addon-a11y';
import addonDocs from '@storybook/addon-docs';
import { type Decorator, definePreview as defineStorybookPreview, type ReactRenderer } from '@storybook/react-vite';
import { Array, Effect, Option, Record } from 'effect';
import type { ProjectAnnotations } from 'storybook/internal/types';

import { FITTED_HEIGHT } from '#src/shared/lib/fitted-stories.ts';
import { leaveFocusOutside } from '#src/shared/lib/inert-frame.ts';
import { emulateInStylesheets } from '#src/shared/lib/media-emulation.ts';
import { mountedStyles } from '#src/shared/lib/mounted-styles.ts';
import { namedStep } from '#src/shared/lib/named-step.ts';
import { noteShownStory } from '#src/shared/lib/shown-story.ts';
import { emulateInBrowser, isInTestBrowser } from '#src/shared/lib/test-browser.ts';
import { AXE_OPTIONS } from '#src/shared/model/accessibility-rules.ts';
import type { LookedInto } from '#src/shared/model/axe-findings.ts';
import { decodeFeatures, featuresOf, SYSTEM_FEATURES } from '#src/shared/model/media-features.ts';
import type { TestedStory } from '#src/shared/model/tested-story.ts';
import { DocsFrame } from '#src/shared/ui/docs-frame.tsx';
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
   * The colour its parts stand on, as a CSS colour. Where the stylesheet follows the reader's scheme, this is the token
   * of its ground: a colour written out stays as it is under words that turn light.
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
   * What axe cannot decide on any page a part is on, such as text over a picture: the rule, the place, and what proves
   * it instead. A story that alone has such a place names it in its own `parameters.undecided`.
   */
  readonly undecided?: readonly LookedInto[];
  /**
   * The window sizes its parts are looked at in, by the key a story's `globals.viewport.value` names.
   */
  readonly windows: {
    readonly [key: string]: WindowSize;
  };
}

/**
 * A global a reader can set, as Storybook has one.
 */
type GlobalType = NonNullable<ProjectAnnotations<ReactRenderer>['globalTypes']>[string];

/**
 * The toolbar's menu for one media feature: as the reader's machine has it, or on.
 * The first is no choice, so the menu stands out only once something is chosen.
 */
const featureMenu = (title: string, icon: 'contrast' | 'stop', on: string): GlobalType => {
  return {
    description: title,
    toolbar: {
      dynamicTitle: false,
      icon,
      items: [
        {
          title: `${title} as in your system`,
          type: 'reset',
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
 * The menus the toolbar gets.
 */
const GLOBAL_TYPES = {
  // Without a menu, as the forced colours below: a page follows
  // the reader's own system, and only the tests set another.
  colorScheme: {
    description: 'Dark system',
  },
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
 * Lays a contributor's ground behind its story, whatever its stylesheet gives the page. It names the element and no
 * class of Storybook's, which the page of a test does not have: a test would then see another ground than a reader.
 */
const groundStyles = (ground: string): string => {
  return `body { background: ${ground} !important; }\n`;
};

/**
 * The room round a story with Storybook's layout `padded`: that of a part that brings none, whose words would touch the
 * edge of the window. Storybook's own hangs on a class the page of a test does not have, as its ground would.
 */
const roomStyles = ({ layout }: TestedStory['parameters']): string => {
  if (layout !== 'padded') {
    return '';
  }

  return 'body { padding: 24px !important; }\n';
};

/**
 * Shows a story to a reader under the media features its globals name, whenever it is drawn: its stylesheets read so
 * before the story does, so one that reads what a token is worth reads the right one.
 */
const withMediaFeatures: Decorator = (story, { globals }) => {
  const features = Option.getOrElse(featuresOf(globals), () => {
    return SYSTEM_FEATURES;
  });

  if (!isInTestBrowser()) {
    emulateInStylesheets(document, features);
  }

  return story();
};

/**
 * How a contributor's parts are shown: their docs pages and its window sizes.
 */
const parametersOf = ({ windows }: ContributorPreview) => {
  return {
    docs: {
      container: DocsFrame,
      page: DocsPage,
      story: {
        height: FITTED_HEIGHT,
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
 * What happens before a contributor's story is drawn, and gives back what ends it: the focus stays with a
 * page that shows the story as a picture, a test's story is noted for what looks into it, the tests' browser
 * takes on the story's media features, and the contributor's stylesheet is put into the page.
 */
const beforeStory = ({ ground, styles }: ContributorPreview) => {
  return (story: TestedStory) => {
    leaveFocusOutside();

    return Effect.gen(function* () {
      if (isInTestBrowser()) {
        noteShownStory(story);

        // A global misspelt in a story fails its test; one in a reader's address counts for nothing.
        const features = yield* decodeFeatures(story.globals);

        yield* emulateInBrowser(features);
      }

      return yield* mountedStyles(Array.join([groundStyles(ground), roomStyles(story.parameters), styles], ''));
    }).pipe(Effect.runPromise);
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
    beforeEach: beforeStory(contributor),
    decorators: [withMediaFeatures],
    globalTypes: GLOBAL_TYPES,
    initialGlobals: {
      ...SYSTEM_FEATURES,
    },
    parameters: {
      ...parametersOf(contributor),
      a11y: {
        options: AXE_OPTIONS,
        test: 'error',
      },
      // Without a margin, which would stand round a contributor's window too. A part that needs one asks for `padded`.
      layout: 'fullscreen',
      undecidedAnywhere: contributor.undecided ?? [],
    },
    runStep: namedStep,
    tags: [...contributor.tags],
  });
};
