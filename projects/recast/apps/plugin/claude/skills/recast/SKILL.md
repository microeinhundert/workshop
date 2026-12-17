---
name: recast
description: Use to place the person from one photo into another photo with FLUX, replacing someone in the scene or adding the person to it, and for every change, repeat, variation or lookup of such an image until the user leaves the task. Generates only with the FLUX MCP server's tools, never another image provider.
---

# Recast

Recast composes the **person** of one photo into the **scene** of another and keeps the person's identity and the scene's realism in every image. The images come from the FLUX MCP server's Studio tools, whose names start with `studio_` (`studio_runs_create` makes the images). Look the tools up by name before anything else:

- **No tool of the `flux` server, or a sign-in is asked for** → Ask the user to sign in to it, with `/mcp` or with `claude mcp login plugin:recast:flux` in a terminal, granting Studio access, and stop.
- **The server has tools, but not the ones named here** → Say that FLUX's tools have changed and Recast needs an update, and stop. Signing in again does not help.

Keep upload URLs, raw payloads and image bytes out of the chat.

Keep the **plan** of each composition in the conversation: the photos' asset IDs in their order, the mode, the confirmed choices, the caption, the layout, the resolution, and the run ID and asset ID of every image made from it. Later turns change the plan, never rebuild it from memory of the result.

## Which operation?

Read the request against the plans already in the conversation. Ask which image is meant when more than one could be.

- **Find earlier images** → `studio_runs_list` for the latest ones, `studio_assets_search` for one the user describes. List the images by date and a few words of their caption, each with its link, and ask which one is meant.
- **More of the same, unchanged** → A new run from the finished one ([variations](references/generate-and-deliver.md#variations)).
- **Different clothes on a finished image, nothing else changed** → The try-on tool ([outfit-only changes](references/generate-and-deliver.md#outfit-only-changes)).
- **Any other change** → Change the plan: keep every choice the change does not touch, reopen only those it does, and build again from the original scene and person.
- **A new composition** → Gather the photos, then choose the mode.

## Gather the photos

The scene comes first and the person second; a further photo is a **reference** that contributes only the traits the user names (an outfit, a product, a pose). Get each photo into FLUX as [generate and deliver](references/generate-and-deliver.md#photos) describes, look at both before any question, and ask for whichever is missing. A missing scene the user names or describes, and a named product, are searched for on the web first ([photos from the web](references/web-search.md)); the person photo always comes from the user and is never searched for. A person photo whose face is hidden, tiny or shared with others gets one question about whom to use.

## Choose the mode

Ask with the `AskUserQuestion` tool, two options:

- **Surprise me**: "I choose the creative answers for you from your photos and preferences, then generate one image."
- **Walk through**: "Choose the creative details step by step, then generate one image."

Walk through is the default when the user leaves it open. Choosing either mode is the paid intent for one image.

## Make the choices

Resolve the [choices](references/questions.md) in their order.

- **Walk through** → Ask each choice with `AskUserQuestion`, one at a time, and wait ([questions](references/questions.md#asking-in-walk-through)).
- **Surprise me** → Decide each choice yourself from the photos and the user's stated preferences, in the same order, and ask only a blocking clarification. Name the decisions in one sentence when the image is delivered.

## Build every image

1. Settle the [pose](references/pose.md), the [hair fall](references/hair-fall.md) and any [named product](references/products.md) against the photos. Recheck them after a choice or reference changes.
2. Write the [caption as one final frame](references/one-final-frame.md) and measure its [layout](references/box-layout.md). Write the caption and every box `desc` to the [FLUX prompting rules](references/flux-prompting-rules.md) and run their [optimization pass](references/flux-prompting-rules.md#optimization-pass) before sending.
3. Check the plan against the request and every confirmed choice.
4. [Generate and deliver](references/generate-and-deliver.md) in this turn, only with paid intent.

## Spending

Every image spends the user's FLUX credits.

- **Paid intent**: choosing a mode for a new composition, asking for a concrete change, or asking to generate authorizes one image. It holds through the choices that follow. Uploads, answers, settings and advice alone authorize nothing.
- **More than one**: a request for several images without a number gets the count question ([questions](references/questions.md#count)); never assume a number, even in Surprise me.
- **Say the count first**: name how many images a call makes before making it.
- **Hold**: when the user asks to wait or only to prepare, finish the plan and stop before generating; generate only when they ask.
- **Stop** on request. A call already sent cannot be taken back; say so.
