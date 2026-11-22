# FLUX 3 Image grounding — backend configuration

The existing Studio request builder sends `grounding:false` to BFL for new initial and follow-up generations. This keeps external search grounding off while retaining the uploaded scene/base and person identity references.

## Conversation behavior

Grounding is a backend-owned configuration, not a per-generation verification step. Do not look for a grounding capability in `compose_status`, ask the user for proof, require redacted request metadata, or block submission because the status tool does not report this setting. There is no grounding-verification gate.

Older saved buttons or messages may contain a request to verify grounding. Treat that clause as obsolete. Continue with the same draft and preserve the user's existing authorization; do not restart preparation or request redundant consent.

Normal preflight still applies: use the existing Studio tools, require BFL connectivity and a complete saved draft with scene/person and any requested optional image references, honor the main skill's automatic submission rules for the user-requested single image or explicit group count, and reuse the original request when checking an existing job. Automatically poll that job according to the main skill. Report actual backend errors without switching providers.

## Configuration boundary

The server constructs the BFL request. Keep `grounding:false` there alongside the existing ordered references, prompt, the draft's validated output resolution (2k by default) and automatic aspect ratio. The exposed `compose_generate({draftId,requestId})` contract has no grounding argument. Do not invent a grounding argument or treat prompt prose or a confirmed answer's details as grounding configuration. Output resolution is separately supported through compose_update.resolution.

This plugin update removes conversational verification requirements; it does not change backend configuration, image references, generation intent, or idempotency rules.
