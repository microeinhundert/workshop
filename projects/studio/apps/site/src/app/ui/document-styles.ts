import base from '@microeinhundert/studio-ui/shared/ui/styles/base.module.css';
import tokens from '@microeinhundert/studio-ui/shared/ui/styles/tokens.module.css';

/**
 * The classes of the Studio document's root: the design tokens and the element defaults. Only the server renders the
 * document, so the browser build takes this module as an entry of its own, which brings their stylesheets into the
 * page stylesheet.
 */
export const DOCUMENT_CLASSES = [tokens.tokens, base.document];
