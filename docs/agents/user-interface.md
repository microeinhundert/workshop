# User interface

Every interface a user sees is held to the **craft bar**: it looks like the work of a professional human designer, built by developers with an eye for detail who went the extra mile, and its UX belongs to the top 1% of the web, a fair rival to Apple's. Design and polish come first: the aim is a user who is delighted, beyond a screen that works.

- **Iterate to the bar.** The first version that works is a draft: look at the rendered result (screenshots at a phone and a desktop width), hold it against the craft bar and rework it until it stands there. A UX compromise that remains is named in the pull request as an open point. The `impeccable` skill carries the critique and polish passes. Done when no screen and no state is left that a professional designer would send back.
- **Self-explaining.** Two minutes of clicking, tapping and swiping around are enough for a user to understand what the product is for and how it works, with no explanation. Guide with visuals, visual hierarchy and purposeful animation where text would otherwise explain, and give every state (empty, loading, error, done) a visible next step, so no user is left stranded.
- **Shown with the pull request into `main`.** A change of look in a workspace with stories can be seen on the review page of `npm run storybook:review`: go through it yourself, and have the pull request name the command for the owner, who looks when he comes to merge. The [screenshots before and after](work-tracking.md#the-steps-of-a-tickets-session) are in the pull request all the same, those of what the page names as shown by no story included ([The review of a change of look](../../apps/storybook/AGENTS.md#the-review-of-a-change-of-look)).

The rules beneath the bar:

- **Cards.** One number and one short label, with the details on hover (on focus and tap where there is no pointer); a sentence belongs outside a card.
- **Type.** One typeface on a small scale: 20 px, 16 px and 14 px by default. A further size is added where the content needs one (a display size for a page's headline, a smaller one for a caption or a dense table), each a named step of the scale that is reused wherever it fits. Medium is the default weight and semibold the heaviest.
- **Words.** Every text in the interface that you write, change or review (a label, a dialog, an error, an empty state, an accessible name) goes through the `better-microcopy` skill, which takes the place of `impeccable`'s `clarify`.
- **Hierarchy.** Colour creates it; font weight stays as the type rule sets it.
- **Components.** In every project with React, a component a person works with (presses, moves, chooses from, types into, opens, or follows the progress of) is built on [`react-aria-components`](https://react-aria.adobe.com), which gives its behaviour, names, keys and focus; its look stays ours. Where the library has no such part, or its part does not fit, take the hooks it is made of (`react-aria`, `react-stately`, at the versions it pins). The `react-aria-docs` MCP server gives its pages; they describe the newest version, so the installed types decide.
  - Two may stand without it: what comes from a site's own component library, such as Fumadocs, and a plain native control that does all it has to by itself, such as the Search button of the docs' page for a missing address. Any other raw one says in a comment beside it why the library does not do.
- **Spacing.** Every value comes from the spacing scale, and the distance says what belongs together (Gestalt, below).
- **Stability.** Content keeps its place while it loads and changes (reserve the space), and every change of state is eased.
- **Icons.** One icon pack in one weight across the whole product.
- **Motion.** Smooth, and each motion and interaction carries a message, a feeling or feedback.
- **Real content.** Design with real content and real data, from the first draft on.
- **Worst content.** Try to break the interface with the worst content (the longest name, an empty and a huge list, a missing image, a slow connection, the narrowest screen) before the client sees it.

## Gestalt

People see groups before they read words, so every layout follows the **gestalt principles**: its structure is right when it can be read with the text blurred.

- **Proximity.** What belongs together stands together. The space between groups is clearly larger than the space inside one, about twice, and a text is always nearer to what it belongs to than to anything else: a label to its value, a heading to its section, a note to its button.
- **Whitespace.** Text always has room on every side, at every size of the screen and with the worst content. Where room is short, decoration gives way first, then the space between groups down to its least step; the space around text and the size of the type stay.
- **Similarity.** What does the same looks the same, on every screen, and what does something else looks different: one look for one role of text, one kind of button for one weight of action.
- **Alignment and continuity.** The eye follows a line, so edges, baselines and columns share few lines, and each element stands on one of them.
- **Common region.** A rule, a surface or a frame groups more strongly than distance. Use it where distance alone cannot say it, and once: a card in a card says nothing.
- **Closure.** A shape that is cut off or only outlined is still read as whole, as long as what remains can be mistaken for nothing else: check a cropped word letter by letter.
- **Figure and ground.** What is read stands out from what surrounds it: a picture or a light behind or beside a text never competes with it.
- **Focal point.** One element of a screen differs from all others, and it is what the person came for.
- **Common fate.** What moves together belongs together: a group enters, leaves and changes as one, and what stays keeps still.
- **Prägnanz.** The simplest arrangement that carries the content wins: take away every element whose absence nobody would notice.

Check it on the rendered screen, at its smallest and its largest size: blur the picture and name the groups, the order and the focal point, then compare them with what the content means. A distance that must hold is held by a test that measures it, where the interface has tests in a browser.
