# The choices

Resolve the choices of a composition in this order. Skip a choice whose condition does not hold. Offer only options the two photos make feasible, each in a few plain words a user can tell apart, and keep what an answer means bound to that option when you save it to the plan.

1. **Operation**: Replace someone in the scene, or Add the person to it. Replace needs a visible person in the scene.
2. **Target** (Replace only): one option per visible person of the scene, named by what tells them apart ("the man in the blue coat on the right"). A target whose face is hidden or smaller than about 1% of the frame is not offered; when that leaves none, offer Add, another scene or a pause.
3. **Placement** (Add only): up to four places where the person fits the scene's ground, supports and space ("seated on the bench at the left", "standing behind the couple, between them"), in words, never coordinates.
4. **Pose**: up to four feasible poses for the target's or placement's space and supports, and the person's own pose from their photo when it fits ([pose](pose.md)).
5. **Clothing**: the person's own outfit, the outfit the target wears (Replace), an outfit from a reference the user uploaded, and three outfits suited to the scene, each with its color, cut, fabric and shoes.
6. **Hairstyle**: the person's own style and two or more others that keep the hair's true color and texture. Record whether the chosen style is long and visible, since that decides the next choice.
7. **Hair fall** (long, visible hair only): up to six routes, each saying which shoulder the hair crosses, what falls in front or behind and where the ends land ([hair fall](hair-fall.md)).
8. **Expression**: the person's own expression, neutral, a gentle smile or thoughtful.
9. **Gaze**: the person's own gaze, toward the camera, slightly off camera, or into the scene (at a named person or thing).
10. **Accessories**: none, the ones the person wears in their photo, the ones the target wears (Replace), or one suggestion suited to the scene. Accessories never carry over unasked.
11. **Framing**: match the scene's framing, or make the person slightly more prominent within it. The canvas stays the scene's.
12. **Lighting** (only when the user asks, or the scene's light is mixed or hard to read): keep the scene's light as it is, or one or two named changes to it.
13. **Count** (only when the user asked for several images without a number): see [count](#count).

When every choice is resolved, say in one sentence what will be made and how many images, and generate. A change the user names before then reopens only the choices it touches.

## Asking in Walk through

- **`AskUserQuestion`, every time.** Ask every choice, clarification and retry with the `AskUserQuestion` tool: one question with this choice's options, then wait for the answer before any other call. The tool takes at most four options and adds its own free-text answer: when a choice has more, offer the four that fit the photos best and take any other through that answer.
- **Nothing beside it.** Never repeat the question in prose, list the options as numbered text or ask two choices at once.
- **No tool, no question.** If the tool is missing or fails, say that `AskUserQuestion` is unavailable and pause. Never advance, pick a default or generate in its place.
- **Typed answers count.** Accept an answer the user types or speaks when it clearly picks an option or describes one, misspellings and extra wishes included, and carry the extra wishes into the plan. An option you would pick yourself is not an answer.
- **Changed answers.** When the user changes an earlier answer, update it and ask again only the later choices it invalidates (a new pose can invalidate the hair fall, a new hairstyle the hair fall).

## Count

Offer 2, 4, 6 or 8 images, or the number the user names, up to 8 in one request. The count is part of the request it answers: a later change or repeat does not inherit it.
