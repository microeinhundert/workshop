import type { Html } from '@effect/ui/html';
import { FactTile, FactTileMarked } from '@microeinhundert/studio-ui/shared/ui/fact-tile/fact-tile.ts';
import { FactTiles, FactTilesIdSchema } from '@microeinhundert/studio-ui/shared/ui/fact-tiles/fact-tiles.ts';
import { LoadingText } from '@microeinhundert/studio-ui/shared/ui/loading/loading.ts';
import { PrivacyDot } from '@microeinhundert/studio-ui/shared/ui/privacy-dot/privacy-dot.ts';
import { Array } from 'effect';

/**
 * Props of {@link ResultFacts}: the image's format, pixel dimensions and file size, as labels, and whether they are
 * stand-ins while the details load.
 */
export interface ResultFactsProps {
  readonly dimensions: string;
  readonly format: string;
  readonly isPlaceholder: boolean;
  readonly size: string;
}

/**
 * One of the image's own facts: its name and its value, as a label.
 */
interface ResultFact {
  readonly term: string;
  readonly value: string;
}

/**
 * Props of {@link ResultFactsValue}: whether the facts are stand-ins while they load, and the fact.
 */
interface ResultFactsValueProps extends ResultFact {
  readonly isPlaceholder: boolean;
}

/**
 * Options of {@link ResultFactsValue}.
 */
interface ResultFactsValueOptions {
  /**
   * The props of the value.
   */
  readonly props: ResultFactsValueProps;
}

/**
 * The image's own facts, after the model every image shares: its format, its pixel dimensions and its file size.
 */
const ownFacts = ({ dimensions, format, size }: ResultFactsProps): readonly ResultFact[] => {
  return [
    {
      term: 'Format',
      value: format,
    },
    {
      term: 'Dimensions',
      value: dimensions,
    },
    {
      term: 'File size',
      value: size,
    },
  ];
};

/**
 * One of the image's own facts, its value drawn as a shimmering bar of the stand-in's length while it loads.
 */
const ResultFactsValue = <Msg>(h: Html.H<Msg>, options: ResultFactsValueOptions) => {
  const { isPlaceholder, term, value } = options.props;

  return FactTile(h, {
    props: term,
    view: [
      LoadingText(h, {
        props: {
          isPlaceholder,
        },
      }).children(value),
    ],
  });
};

/**
 * Options of {@link ResultFacts}.
 */
export interface ResultFactsOptions {
  /**
   * The props of the facts.
   */
  readonly props: ResultFactsProps;
}

/**
 * The section of facts about the finished image under its label: the model that made it, which every image shares
 * and is named while the rest loads, then its format, its pixel dimensions and its file size.
 */
export const ResultFacts = <Msg>(h: Html.H<Msg>, options: ResultFactsOptions) => {
  const { isPlaceholder } = options.props;

  return FactTiles(h, {
    props: {
      id: FactTilesIdSchema.make('result-facts-title'),
      title: 'About the file',
    },
    view: [
      FactTile(h, {
        props: 'Model',
        view: [
          FactTileMarked(h, {
            props: 'BFL FLUX 3.1 Image',
            view: [PrivacyDot(h)],
          }),
        ],
      }),
      ...Array.map(ownFacts(options.props), (fact) => {
        return ResultFactsValue(h, {
          props: {
            ...fact,
            isPlaceholder,
          },
        });
      }),
    ],
  });
};
