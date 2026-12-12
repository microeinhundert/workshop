export { generatedPagesMain } from '#src/app/generated-pages-main.ts';

export { writeChangedPages } from '#src/shared/lib/generated-pages.ts';

export { referenceGenerator, type ReferenceGeneratorOptions } from '#src/shared/lib/reference-generator.ts';

export { infoLanguage, isKnownLanguage } from '#src/shared/model/code-languages.ts';

export { codeTexts, commandLinePage, commandLineProblems, ReferenceCommandSchema, ReferenceFlagSchema } from '#src/shared/model/command-line-reference.ts';

export { configurationKeyProblems } from '#src/shared/model/configuration-keys.ts';

export { type ConfigurationPageOptions, configurationReferencePage, type SectionNaming } from '#src/shared/model/configuration-page.ts';

export { codeBlock, encodeJson, frontMatter, type GeneratedPage, inlineCode, mdxText, pageText, table, tableCell } from '#src/shared/model/markdown.ts';

export { ReferenceUnreadable } from '#src/shared/model/reference-failures.ts';

export { alternativesOf, documentOf, itemsOf, type JsonRecord, type Keywords, keywordsOf, propertiesOf, recordValueOf, resolve, type SchemaDocument, typeText, valueText } from '#src/shared/model/schema-reference.ts';
