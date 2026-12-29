import { LookupTable } from '@microeinhundert/effect-kit';
import { Function, Number, Option, pipe, String } from 'effect';
import type { ReactElement, ReactNode } from 'react';

import preview from '#.storybook/preview.ts';
import { TokenSheet } from '#.storybook/sheet.tsx';
import { OPENING_WINDOW, Row } from '#.storybook/surroundings.tsx';
import { groupsOn, type Token } from '#.storybook/token-groups.ts';
import { TokenList } from '#.storybook/token-list.tsx';
import { useMeasured } from '#.storybook/use-measured.ts';
import { ButtonCommand } from '#src/shared/ui/button.tsx';
import { FactList } from '#src/shared/ui/fact-list.tsx';
import { Lead } from '#src/shared/ui/lead.tsx';
import { Note } from '#src/shared/ui/note.tsx';

/**
 * Props of what shows one token.
 */
interface TokenProps {
  readonly token: Token;
}

/**
 * Each step of type as the part of the Launcher that is set in it.
 */
const SPECIMENS = LookupTable.make({
  Control: (
    <Row>
      <ButtonCommand buttonRef={null} isBusy={false} label="Use softened flashes" look="other" onPress={Function.constVoid} size="normal" />
      <ButtonCommand buttonRef={null} isBusy={false} label="Start the Stage" look="other" onPress={Function.constVoid} size="small" />
    </Row>
  ),
  Display: (
    <>
      <div className="surroundings-display">
        This Show has
        <br />
        flashing lights
      </div>
      <Row>
        <ButtonCommand buttonRef={null} isBusy={false} label="Start the Stage" look="slab" onPress={Function.constVoid} size="normal" />
      </Row>
    </>
  ),
  Lead: <Lead lines={['Flashing lights can set off seizures in', 'people with photosensitive epilepsy.']} tone="plain" />,
  Text: <Note lines={['Nothing is sent before a yes.', 'Change your answer at any time, at the top right.']} tone="plain" />,
  Voice: (
    <FactList
      caption={Option.none()}
      facts={[
        ['What went wrong and', 'where in the code'],
        ['Your Mac’s chip, memory', 'and macOS version'],
      ]}
    />
  ),
});

/**
 * A length as the browser says it, to a tenth of a pixel.
 */
const roundedPixels = (length: string): string => {
  return pipe(
    length,
    String.replace('px', ''),
    Number.parse,
    Option.match({
      onNone: Function.constant(length),
      onSome: (pixels) => {
        return `${pixels.toFixed(1)} px`;
      },
    }),
  );
};

/**
 * How large the font of an element is, in words.
 */
const fontSizeOf = (element: HTMLElement): string => {
  const { fontSize, lineHeight } = getComputedStyle(element);

  return `${roundedPixels(fontSize)} on ${roundedPixels(lineHeight)} in this window`;
};

/**
 * How large a font is in this window.
 */
const FontSize = ({ token: { name } }: TokenProps): ReactElement => {
  const { ref, value } = useMeasured('', fontSizeOf);

  return (
    <>
      <div
        ref={ref}
        style={{
          display: 'contents',
          font: `var(${name})`,
        }}
      />
      <p className="sheet-measured">{value}</p>
    </>
  );
};

/**
 * What shows a token of type beside its value: a face in its own letters, and a font by its size.
 */
const showType = (token: Token): ReactNode => {
  if (String.startsWith(token.name, '--face')) {
    return (
      <div
        style={{
          font: `700 2rem / 1.2 var(${token.name})`,
        }}
      >
        Perihelion 1:20
      </div>
    );
  }

  if (String.includes(token.name, '-font')) {
    return <FontSize token={token} />;
  }

  return null;
};

/**
 * Every step of type, read from the stylesheet the app itself uses.
 */
const meta = preview.meta({
  globals: OPENING_WINDOW.globals,
  tags: ['!autodocs'],
  title: 'Foundations/Type',
});

/**
 * The steps of type, each as the part that is set in it, with what it is made of.
 */
export const Type = meta.story({
  render: () => {
    return (
      <TokenSheet
        groups={groupsOn('type')}
        lead={['One face in five steps.', 'The largest is the narrowest, the smallest the widest.']}
        place="beside"
        show={({ name, tokens }) => {
          return (
            <>
              {pipe(SPECIMENS.lookup(name), Option.getOrNull)}
              <TokenList show={showType} tokens={tokens} />
            </>
          );
        }}
        title="Type"
      />
    );
  },
});
