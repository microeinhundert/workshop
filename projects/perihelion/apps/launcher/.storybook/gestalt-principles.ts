import { below, edgeOf, group, type Mark, type OtherTokens } from '#.storybook/miniature.tsx';

/**
 * A screen that depends on a principle, and what is to be seen on it.
 */
interface PrincipleFigure {
  readonly isBlurred?: boolean;
  readonly marks?: readonly Mark[];
  readonly otherTokens?: OtherTokens;
  readonly says: string;
  readonly screen: string;
  readonly verdict: string;
}

/**
 * A gestalt principle, and how the Launcher applies it.
 */
interface Principle {
  readonly explanation: string;
  readonly figures: readonly PrincipleFigure[];
  readonly name: string;
}

/**
 * The principles in the order the rules for user interfaces have them.
 */
export const PRINCIPLES: readonly Principle[] = [
  {
    explanation: 'The space between two groups is about twice the space inside one. The page about spacing names every distance by the relation it stands for.',
    figures: [
      {
        marks: [below('.facts-caption', '.facts-items')],
        says: 'A label and its facts, near each other.',
        screen: 'the question beside a ready Stage',
        verdict: 'Inside a group',
      },
      {
        marks: [below('.page-rule', '.facts'), below('.facts', '.page-foot')],
        says: 'The rule, the facts and the buttons, about twice as far apart.',
        screen: 'the question beside a ready Stage',
        verdict: 'Between groups',
      },
    ],
    name: 'Proximity',
  },
  {
    explanation: 'Text keeps its room in every window. Where that is low, the name below the page gives way: its letters become lower, and the distance to them stays.',
    figures: [
      {
        marks: [below('.page-foot', '.name')],
        says: 'The space over the name holds, whatever stands above it.',
        screen: 'the question beside a ready Stage',
        verdict: 'A full page',
      },
      {
        marks: [below('.page-foot', '.name')],
        says: 'Where less is said, the room stays empty.',
        screen: 'a full disk',
        verdict: 'A short page',
      },
    ],
    name: 'Whitespace',
  },
  {
    explanation: 'A title, a lead, a fact and the main step look the same wherever they are, so a page that is new to someone is read like one they know.',
    figures: [
      {
        marks: [group('.title'), group('.lead'), group('.page-actions > :first-child')],
        says: 'A title, a sentence, and one bright step.',
        screen: 'a source out of reach',
        verdict: 'A failure',
      },
      {
        marks: [group('.title'), group('.lead'), group('.page-actions > :first-child')],
        says: 'The same three in the same places; only its colour warns.',
        screen: 'the warning of flashing light',
        verdict: 'A warning',
      },
    ],
    name: 'Similarity',
  },
  {
    explanation: 'Everything begins at the margin or at one of two columns, and those stand on letters of the name: the second E on a page, and the H on a poster.',
    figures: [
      {
        marks: [edgeOf('.title'), edgeOf('.page-lead')],
        says: 'The lead and the note begin where the second E does.',
        screen: 'the question beside a ready Stage',
        verdict: 'A page',
      },
      {
        marks: [edgeOf('.title'), edgeOf('.poster-words > :nth-child(2)')],
        says: 'The second sentence begins where the H does.',
        screen: 'a ready Stage',
        verdict: 'A poster',
      },
    ],
    name: 'Alignment and continuity',
  },
  {
    explanation: 'One rule per page divides what is the case from what can be done about it. There are no cards, and only what is pressed has a frame.',
    figures: [
      {
        marks: [group('.page-title', '.page-lead')],
        says: 'What is the case.',
        screen: 'a source out of reach',
        verdict: 'Above the rule',
      },
      {
        marks: [group('.page-facts', '.page-foot')],
        says: 'What to do now.',
        screen: 'a source out of reach',
        verdict: 'Below the rule',
      },
    ],
    name: 'Common region',
  },
  {
    explanation: 'The name is read as a whole although its foot lies below the window. A tenth is all that may be cut: any more, and its E would be an F.',
    figures: [
      {
        marks: [group('.name')],
        says: 'Every letter is still itself.',
        screen: 'the question beside a ready Stage',
        verdict: 'Cut off',
      },
      {
        marks: [group('.name')],
        says: 'The outline of a sign without light is enough.',
        screen: 'a full disk',
        verdict: 'Only outlined',
      },
    ],
    name: 'Closure',
  },
  {
    explanation: 'Below a page, half of the ground lies over the light in the name, so it never outshines the words.',
    figures: [
      {
        says: 'The words come first.',
        screen: 'the question beside a ready Stage',
        verdict: 'Right',
      },
      {
        otherTokens: {
          '--dim-page': '0',
        },
        says: 'In full light, the name is what one looks at.',
        screen: 'the question beside a ready Stage',
        verdict: 'Wrong',
      },
    ],
    name: 'Figure and ground',
  },
  {
    explanation: 'Seen with half-closed eyes, each screen has one thing that differs from all others: what the person came for.',
    figures: [
      {
        isBlurred: true,
        says: 'The light, and then the one bright button.',
        screen: 'a ready Stage',
        verdict: 'A poster',
      },
      {
        isBlurred: true,
        says: 'The yellow title, and then the safer answer.',
        screen: 'the warning of flashing light',
        verdict: 'A warning',
      },
    ],
    name: 'Focal point',
  },
  {
    explanation: 'The words of a screen leave together and arrive together, while the name goes its own way. The page about movement shows when each of them does.',
    figures: [
      {
        marks: [group('.page')],
        says: 'They come and go as one.',
        screen: 'the warning of flashing light',
        verdict: 'The words',
      },
      {
        marks: [group('.name')],
        says: 'It stays through all of it, and only changes its place.',
        screen: 'the warning of flashing light',
        verdict: 'The name',
      },
    ],
    name: 'Common fate',
  },
  {
    explanation: 'Where nothing can be done, there is nothing to press. A screen has as few elements as its moment needs.',
    figures: [
      {
        says: 'One sentence, one title and the name.',
        screen: 'a Stage that is looked for',
        verdict: 'Nothing to do',
      },
      {
        says: 'One step, and it is the only bright surface.',
        screen: 'a Stage that has closed',
        verdict: 'One thing to do',
      },
    ],
    name: 'Prägnanz',
  },
];
