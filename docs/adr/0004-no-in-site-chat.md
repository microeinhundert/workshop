# Studio has no in-site chat; ChatGPT stays the only conversation

- Status: accepted
- Date: 2026-11-22
- Issue: #75 (part of #68)

## Context

#68 planned a ChatGPT-like chat on the Site: the Worker would sign in through Codex's device-code flow and call
`chatgpt.com/backend-api/codex/responses` on the owner's ChatGPT plan, behind a `ConversationModel` port. The spike for
#75 built that flow as a local Worker (`wrangler dev`, workerd), following `openai/codex` at
`d4014cb19d23614be39c0cf57d981e042ba0763a`:

- Device-code sign-in works from a Worker: `auth.openai.com` accepts the start, the polling and the token exchange.
- Every request from a Worker to `chatgpt.com/backend-api/codex/responses` answers 403 with ChatGPT's HTML "blocked"
  page. Workers add a `CF-Worker` header to every outgoing request, and it cannot be removed. Without real tokens, a
  bare request, one with the Codex CLI's headers and one with a fake bearer token all got the block page from workerd,
  while the same request from Node on the same machine got JSON `401 Unauthorized`.

The remaining routes were an OpenAI API key, which ChatGPT subscriptions do not include and which is billed per use, or
a relay outside Cloudflare, which adds a second service to run and secure for an unofficial route.

## Decision

Studio offers no conversation of its own. ChatGPT, through the plugin and its MCP tools, stays the only place a
composition is discussed; the Site keeps its gallery, detail, group, favorites and repeat pages. The chat slices #76,
#77 and #78 are not built, and the spike code is deleted.

## Consequences

- No Codex tokens, conversations or messages are stored; the D1 schema holds only Studio's records.
- The stage catalog (#74) serves the plugin's skill and the MCP tools alone.
- Revisiting an in-site chat starts from this record: a model reached from a Worker needs an API key or a non-Cloudflare
  relay.
