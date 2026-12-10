/**
 * Stands for a component module that defines its component and imports the commands beside it by its `#src` alias,
 * since relative imports are forbidden: the rule reads the text `Html.component(` and the quoted specifier of the
 * import.
 */
export const issuer = ['Html.component(', "import { SaveCard } from '#src/app/ui/card/card-commands.ts'"];
