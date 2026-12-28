# Comments and citations

## What a comment says

- A comment says what the thing is now, never what it was or is yet to be, and is not labelled with an issue's number: a number stands only behind a reason that comes from it.

## Comments that silence a tool

- A comment that silences a tool gives its reason, at least two words that say more than its directive and the rules it names, ended with a full stop; first fix what the tool reports. `house/require-suppression-reason` holds the TypeScript and JavaScript of the workspaces to it, and the `suppression-reasons` Check every other file. An end marker (`oxlint-enable`, `NOLINTEND`) needs none.
  - Oxlint and React Doctor: `// oxlint-disable-next-line <rule> -- <reason>`, `// react-doctor-disable-next-line <rule> -- <reason>`.
  - TypeScript and the Effect diagnostics: `// @ts-expect-error <reason>`, `// @effect-diagnostics-next-line <rule>:off -- <reason>`.
  - Coverage: `/* v8 ignore next -- @preserve <reason> */`.
  - clang-tidy and clang-format: `// NOLINTNEXTLINE(<check>): <reason>`, `// clang-format off: <reason>`.
  - ShellCheck: `# shellcheck disable=<code> # <reason>`.
  - The formatter (`oxfmt-ignore`) and Vite (`@vite-ignore`) take their directive with nothing else in the comment, so the reason stands in a comment of its own right before it, which is no JSDoc.

## The JSDoc of a type's members

- A member of an interface or object type is documented in a JSDoc on the member itself, never in the comment of the type: the type's comment says what the type is as a whole, and each property or method says what it holds or does, so an editor shows it where the member is used and a renamed or removed member takes its description with it. `house/member-doc-on-member` reports a type whose comment names one of its own members in backticks (a ``- `name`: …`` list or a sentence such as "its name as `props`").

## Citing a section

- A section is cited, in code and in documents alike, as a Markdown link with its anchor (`docs/conventions/effect.md#codecs` in a comment, from the repository root; `[Codecs](../docs/conventions/effect.md#codecs)` in a document, relative to it), never by its heading's text in quotes: the `section-citations` Check of [`@microeinhundert/repository-checks`](../../packages/repository-checks/README.md) fails on an anchor no heading of the cited document makes, so a renamed section fails at every citation that still names the old one, and on a heading's text in quotes, which no renaming would fail.
