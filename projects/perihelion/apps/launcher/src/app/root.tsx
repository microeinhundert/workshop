import TYPEFACE from '@microeinhundert/perihelion-typeface/RobotoFlex.ttf?url';
import { type ReactElement, type ReactNode, useId } from 'react';
import { I18nProvider } from 'react-aria-components/I18nProvider';
import { Links, Meta, type MetaDescriptor, Outlet, Scripts } from 'react-router';

import { ButtonLink } from '#src/shared/ui/button-link.tsx';
import { Lead } from '#src/shared/ui/lead.tsx';
import { Lines } from '#src/shared/ui/lines.tsx';
import { Name, type NameLight } from '#src/shared/ui/name.tsx';
import { Page } from '#src/shared/ui/page.tsx';
import { Title } from '#src/shared/ui/title.tsx';
import { WindowFrame } from '#src/shared/ui/window-frame.tsx';

import APP_STYLESHEET from '#src/app/app.css?url';

/**
 * The name of an app in which something failed.
 */
const OUTLINE: NameLight = {
  kind: 'outline',
};

/**
 * The language of the page, whichever the Mac speaks.
 */
const LANGUAGE = 'en';

/**
 * Props of {@link Layout}: the page of the current route.
 */
interface LayoutProps {
  readonly children: ReactNode;
}

/**
 * The title of the window.
 */
export const meta = (): readonly MetaDescriptor[] => {
  return [
    {
      title: 'Perihelion',
    },
  ];
};

/**
 * The HTML document of the page.
 */
export const Layout = ({ children }: LayoutProps): ReactElement => {
  return (
    <html lang={LANGUAGE}>
      <head>
        <meta charSet="utf-8" />
        <meta content="width=device-width, initial-scale=1" name="viewport" />
        <Meta />
        {/*
         * The buttons' library writes one rule into every page as a `<style>`, which the policy of this page refuses
         * (`content-policy.ts`). It leaves that out where an element has this id, so the stylesheet, which holds the
         * rule itself, takes the id. The id is the library's own and may change with it: `served-launcher.test.ts`
         * fails then.
         */}
        {/* Fetched with the page, so that its first picture has the letters. A font is only taken over with `crossOrigin`. */}
        <link as="font" crossOrigin="anonymous" href={TYPEFACE} rel="preload" type="font/ttf" />
        <link href={APP_STYLESHEET} id="react-aria-pressable-style" rel="stylesheet" />
        <Links />
      </head>
      <body>
        <I18nProvider locale={LANGUAGE}>{children}</I18nProvider>
        <Scripts />
      </body>
    </html>
  );
};

/**
 * What stands in place of a page that could not be shown, with the way
 * back to the Launcher's own. It is composed as every other failure is.
 */
export const ErrorBoundary = (): ReactElement => {
  const factsAnchor = useId();
  const leadAnchor = useId();

  return (
    <WindowFrame currency="current" entrance="words" header={null} leaving={null} name={<Name light={OUTLINE} place="cropped" />} screenKey="page-error">
      <Page
        actions={<ButtonLink href="/" label="Show the Launcher again" />}
        facts={null}
        factsAnchor={factsAnchor}
        lead={<Lead lines={['Something in the Launcher went wrong.', 'The Stage and what has been downloaded are not affected.']} tone="plain" />}
        leadAnchor={leadAnchor}
        note={null}
        title={
          <Title describedBy={leadAnchor} titleRef={null} tone="plain">
            <Lines lines={['The Launcher', 'couldn’t show this']} />
          </Title>
        }
      />
    </WindowFrame>
  );
};

/**
 * The root route: the page of the current route.
 */
const Root = (): ReactElement => {
  return <Outlet />;
};

export default Root;
