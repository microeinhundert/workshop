import styles from '#src/shared/ui/visually-hidden/visually-hidden.module.css';

/**
 * The class of words only assistive technology reads: drawn nowhere and out of the layout, yet part of the accessible
 * name or description of the element that holds them, of any tag (a `span` in a button's name, the `output` of a
 * status).
 */
export const VISUALLY_HIDDEN = styles.hidden;
