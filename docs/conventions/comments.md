# Comments and citations

## What a comment says

- A comment says why, where the code cannot: a quirk, a workaround, a constraint, a measurement, a choice that looks wrong without its reason. It stands at the code it explains and is as short as the reason allows. Where a better name or type would say it, change the code instead.
- It says what the thing is now, never what it was or is yet to be, and is not labelled with an issue's number: a number stands only behind a reason that comes from it.
- It states its reason itself, and cites a document only for what is too long to say there.
- The JSDoc of a declaration stays the convention: one or a few lines that say what the thing is and guarantees.

## Comments that silence a tool

- A comment that silences a tool gives its reason, at least two words that say more than its directive and the rules it names, ended with a full stop; first fix what the tool reports. `house/require-suppression-reason` and the `suppression-reasons` Check hold every file to it. An end marker (`oxlint-enable`, `NOLINTEND`) needs none.
  - Oxlint and React Doctor: `// oxlint-disable-next-line <rule> -- <reason>`, `// react-doctor-disable-next-line <rule> -- <reason>`.
  - TypeScript and the Effect diagnostics: `// @ts-expect-error <reason>`, `// @effect-diagnostics-next-line <rule>:off -- <reason>`.
  - Coverage: `/* v8 ignore next -- @preserve <reason> */`.
  - clang-tidy and clang-format: `// NOLINTNEXTLINE(<check>): <reason>`, `// clang-format off: <reason>`.
  - ShellCheck: `# shellcheck disable=<code> # <reason>`.
  - The formatter (`oxfmt-ignore`) and Vite (`@vite-ignore`) take their directive with nothing else in the comment, so the reason stands in a comment of its own right before it, which is no JSDoc.

## The JSDoc of a type's members

- A member of an interface or object type is documented in a JSDoc on the member itself, never in the comment of the type, so an editor shows it where the member is used and it goes when the member goes (`house/member-doc-on-member`).

## Citing a section

- A section is cited, in code and in documents alike, as a path or a Markdown link with its anchor (`docs/conventions/effect.md#codecs` from the repository root in a comment, `[Codecs](../docs/conventions/effect.md#codecs)` in a document), never by its heading's text in quotes: the `section-citations` Check fails on both a missing anchor and a quoted heading.
