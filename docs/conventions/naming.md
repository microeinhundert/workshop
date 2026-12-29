# Naming

## Predicates and boolean values

- The name says what holds of the argument, with a verb in the present tense first, so that a condition reads as a sentence (`if (namesFiles(linter))`): `is`, `has`, `can`, `may` or `should` (`are` or `have` where it asks about several things at once), or another verb in the third person where it says more (`misplacesFiles`, `startsWithSlash`).
- No other word comes first: not a past tense (`wasEnded` is `hasEnded`), an adjective or adverb (`sameLine` is `isSameLine`, `onlyFails` is `failsOnly`), a noun (`listContainsNode` is `listsNode`) or the base form of a verb (`holdOnOne` is `holdsOnOne`).
- A hook says it after the `use`: `useIsNear`, not `useNear`.
- `house/predicate-name` reports what the file shows to be a predicate. Review looks for what the rule cannot see: a boolean value, a function whose result only the type checker knows, and a plural noun before the verb (`manifestsMatch`).
- Left out: an `Equivalence` (`sameTexts`), which is a relation handed to other functions; an effect that answers with a boolean; and the key of an object that other code or a stored shape fixes.

## Data fields

- Data fields are camelCase on the domain and on every wire and storage shape the code owns (Schema fields, tool parameters, payloads, query and route parameters, form fields, stored records, log annotations), with one name on both sides, so an own boundary maps no keys.
- Foreign contracts keep the names their owner defines (Sentry's `trace_id`, `_meta` and `openai/*` keys, protocol and HTTP standard names) and are mapped only in their adapter, the one place for `Schema.encodeKeys`.

## Type parameters

- Type parameters are words: the parameters of an effect are `Value`, `Failure` and `Requirements`, and any other names the role it plays (`Item`, `Key`, `Owner`).

## Names that clash

- Modules that must export one name (every React Router route module exports `loader`) are handed out through a barrel as one named wrapper function per module (`sitemapLoader` in `apps/docs/tests/helpers/loaders/sitemap.ts`), since lint bars renamed exports and namespace imports.
- A wrapper of a kit component whose natural name clashes with the kit's own keeps its module's head and adds a word for its role.
