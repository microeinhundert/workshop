# What Epic's terms allow for MetaHuman characters, and where the made assets may be kept

Research for the owner's decision on where the made MetaHumans of the crowd and the performer are kept (#2345), for characters made with the MetaHuman Creator plugin of Unreal Engine 5.9.0. It adds the terms that [realistic-crowd-and-performer.md](realistic-crowd-and-performer.md) could not read.

Written 2026-12-24. This is a reading of published terms, not legal advice.

## The answer in short

- **The governing text is the Unreal Engine EULA of 10 December 2026** (Epic's "update 23"), which came with 5.9. There is no separate MetaHuman licence for 5.6 and later. Epic's own MetaHuman pages still describe the EULA before it.
- **Private storage is allowed on each of the three readings below**, for the owner and for the employees and contractors who work on the stage for him. A copy of the EULA belongs beside the assets. The texts are silent on two points: the company that hosts the storage, and who owns what the cloud returns.
- **This repository is public**, so committing a made character here gives it to everyone. The new EULA can be read to allow that; an older Epic agreement, if it still covers these characters, forbids it. No Epic page read settles which applies.
- **Nothing promises that the cloud's results stay available**, so the made assets need a backup of their own.
- **Pictures and films of the characters may be published**, and the characters may be used outside Unreal Engine.
- **An agent may do the work for the owner**, who answers for what it does.

**Recommendation (judgement, not in any source).** Keep the assets in a private repository or a private bucket with the EULA text in it, and commit here only a manifest (name, version, SHA-256). Put them in a public place only after Epic has answered the question at the end in writing.

## Sources, and how each was read

All were read on 2026-12-24. Epic's legal host `unrealengine.com` answered 403 to every request (`/eula/unreal`, `/eula/mhc`, `/eula/content`, `/eula-change-log/unreal`, its news pages), so the agreements were read in copies that others published. **Before deciding, the owner should open Epic's own pages** (listed at the end) and compare the sections named here.

| Short name       | What it is                                                                                                                                                                                                                             | How far to trust it                                                                                                                                                                                                                                                                                           |
| ---------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **EULA (new)**   | The Unreal Engine EULA, "Last updated: December 10, 2026", in [a public repository's copy](https://github.com/Filoppi/Luma-Framework/blob/49d5697f1b92d242dc4892aadd51c5b4827bae61/Shaders/Unreal%20Engine/Unreal%20Engine%20EULA.txt) | A whole copy, committed 2026-12-16. [Another project's note](https://github.com/JackShort/PsychoEngine/blob/a65109202d5ad361ba85da86520ad9f2c8da6d1d/docs/metahuman.md) describes the same wording independently                                                                                              |
| **EULA (old)**   | The EULA before it, in [the copy a Steam game shows](https://store.steampowered.com/eula/3855380_eula_0)                                                                                                                               | Undated. It holds the MetaHuman clause that existed from 3 June 2025 to 30 October 2026, so it is from between them                                                                                                                                                                                           |
| **Content**      | The Epic Content License Agreement with its MetaHuman Content Addendum, in [a public repository's copy](https://github.com/SAM-tak/GASP-ALS-R/blob/a227dfecfcb2719c2541218cf026c05dfe3290ec/LICENSE)                                   | Committed 2025-09-07. [A public catalogue](https://tmhsdigital.github.io/Free-Game-Dev-Assets/entry/metahuman/) quotes the same addendum as live on 2026-10-13. Whether it changed since is not known                                                                                                         |
| **Licence page** | Epic's [MetaHuman licensing page and FAQ](https://www.metahuman.com/license)                                                                                                                                                           | Epic's page, read directly and without an account. It is a summary, and out of date in three places (below)                                                                                                                                                                                                   |
| **Terms**        | Epic's [Terms of Service](https://legal.epicgames.com/epicgames/tos), updated 10 September 2026                                                                                                                                        | Epic's page, read directly                                                                                                                                                                                                                                                                                    |
| **Change log**   | Epic's [EULA change log](https://www.unrealengine.com/eula-change-log/unreal)                                                                                                                                                          | Not read. Update 22 is quoted by [a public repository](https://github.com/companionintelligence/CI-MetaHuman/blob/6f1d4a7263b0968b5be3daa362f78e4fbeb11f40/README.md), updates 21 and 22 are dated by the note named for the new EULA; what is said of update 23 beyond its text is from a **search snippet** |

Paths without a host are relative to `/Users/Shared/Epic Games/UE_5.9/Engine/`.

## 1. Which document governs

**For characters made in 5.9: the new EULA.**

- "Each version of the Licensed Technology is governed by" the EULA that Epic "originally provided with such version" (EULA new, §8(a)). Epic released 5.9 on 10 December 2026 [with the new EULA](https://forums.unrealengine.com/t/unreal-engine-5-9-released/2880274).
- "From Unreal Engine 5.6, your use of MetaHuman is included" in the Unreal Engine licence (Licence page, "do I need an additional license").
- "The MetaHuman-related technology and tools provided within Unreal Engine are Licensed Technology" (Licence page, "How much do I have to pay").
- The address `unrealengine.com/eula` leads to several texts. The "publishing" and "creators" ones are the older agreements, which this line replaced: "supersedes any prior Unreal Engine End User License Agreement for Publishing" (EULA old, §8(b), which names Creators and MetaHuman Creator too).

**Documents that can still apply beside it.**

- **The Epic Content License Agreement**, for content Epic hands out separately. Its addendum counts as MetaHuman Content "digital human characters created by your use of MetaHuman Creator" (Content, MetaHuman Addendum) and is written for characters "that you download". Whether a character built inside the 5.9 editor falls under it is **not stated anywhere read**.
- **The Fab EULA**, for whatever is bought or taken from Fab, clothing and sample crowds included. The old EULA said so outright: Fab assets "are not Licensed Technology" (EULA old, §1).
- **Epic's Terms of Service**, for the Epic account, and possibly for the cloud services (section 5).
- **The old MetaHuman Creator EULA** (`unrealengine.com/eula/mhc`) covers only the web Creator with 5.5 and earlier, by its own banner, which two public notes quote ([one of them](https://github.com/yuema137/MineWorld/blob/70be0c8399c107e2bca4e4164abbd8dcb5cc0c44/docs/references/UNREAL_ADAPTER_SPIKE.md), §9.4.3).

**What changed, and when.**

| Date             | Change                                                                                                                                                                                                                                                                                                                       |
| ---------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Before June 2025 | Early access: a web application with its own EULA; its characters are for use with Unreal Engine only (Content, MetaHuman Addendum §1)                                                                                                                                                                                       |
| 3 June 2025      | 5.6 leaves early access. New options "enable MetaHumans to be used with any engine or creative software" ([Epic's announcement](https://www.metahuman.com/news/metahuman-leaves-early-access-with-a-feature-packed-new-release)). EULA update 21 bans using MetaHumans to train or test AI                                   |
| 30 October 2026  | Update 22 removes that ban, and the one on the engine as AI training input (Change log)                                                                                                                                                                                                                                      |
| 10 December 2026 | Update 23, with 5.9: a rewritten EULA that lets anyone share the Licensed Technology in source form, allows AI agents, raises the seat threshold from $1 million to $10 million, and **no longer contains the word MetaHuman**, nor the old sentence that named "character models and animations" as the maker's to give out |

**Three statements of Epic's licence page are older than the EULA**: that characters are "Non-Engine Products" (a term the new text does not have), the $1 million threshold, and the ban on AI training (section 4).

## 2. Where the assets may be kept

### What counts as sharing

- To "Distribute" is to make a copy available "publicly or to any other person or entity" (EULA new, §2). Content §3 defines it the same way.
- A copy only the owner can reach is therefore not shared with another person. Whether the company that hosts a private repository or bucket counts as an "entity" that received a copy is **not addressed** in any text read. Fab's summary treats a private repository as an ordinary way to share with collaborators: "directly, via a private repository or in the Project" ([Fab, "You may"](https://www.fab.com/eula); the summary says it is not binding).

### Does a made MetaHuman count as Epic's

The new EULA knows two things and names a character as neither:

- **Epic's part, "Licensed Technology"**: "all Unreal Engine code and related content that Epic provides with Unreal Engine" (EULA new, §1), and works derived from it. The Creator's Core Data (grooms, outfits, textures, template animations) installs into the engine (`Plugins/MetaHuman/MetaHumanCharacter/Content/Optional/`), so it plausibly is such "related content". The word is not explained, and the old terms "Engine Code" and "Examples" are gone.
- **The maker's part**: "the rest of your Product remains yours to license as you choose" (EULA new, §2).

A finished character is likely both: the owner's choices, built from Epic's face, body, hair and cloth (**inference**). So there are three readings, and what may be done differs:

| Reading                                                        | Private, the owner's own machines                                                      | Private, with collaborators                                                                                                                  | Public repository                                                                                                                                                                  |
| -------------------------------------------------------------- | -------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **A. The owner's own work** (EULA new, §2)                     | Yes                                                                                    | Yes                                                                                                                                          | Yes                                                                                                                                                                                |
| **B. Licensed Technology** (EULA new, §3)                      | Yes: the licence is to "use, reproduce, distribute, display, perform, and modify" (§2) | Yes, if "you must provide a copy of this Agreement with the source code" is met; extra limits may be set only for employees and contractors  | Yes by the wording, with the EULA beside it: "You may Distribute the Licensed Technology in source-code format". Whether a binary `.uasset` is "source-code format" is not defined |
| **C. MetaHuman Content** (Content, §4, §8(c) and its addendum) | Yes: "on any of the User's computers" (§8(c))                                          | Only "to employees, affiliates, and contractors", for the owner's project, who pass nothing on and must delete it when no longer needed (§4) | **No**: "you may not Distribute Licensed Content in source format to third parties" (§4)                                                                                           |

- **Which reading is likeliest for 5.9 (inference): A or B.** Epic says of 5.6 and later that the Unreal Engine EULA covers the tools, and that MetaHumans may be sold "on third-party marketplaces" (Licence page, "Can I sell MetaHuman assets"), which C would forbid. But C's addendum still said "may only be used and shared as UE-Only Content" in October 2026, and Epic explains the overlap nowhere read.
- **A fourth doubt: the cloud results.** The rig and the texture sources come from a service, and "Epic's online services are not licensed to you under this Agreement" (EULA new, §8(b)). No text read says who owns what the service returns.
- **The files differ less than the question suggests.** No text read separates `.uasset` meshes, textures, grooms and DNA files from one another.

### Case by case

- **Private Git repository or private object storage, the owner alone.** Allowed on every reading.
- **The same, read by collaborators.** Allowed on every reading for employees and contractors who work on the stage. For somebody who is neither (a volunteer), A and B allow it and C does not name them.
- **CI and build machines.** No text read mentions them. A machine the owner runs, such as the Linux PC of #2810, is his own computer. A rented runner that fetches the assets raises the same unanswered question as the hosting company above, and nobody else should be able to read its caches or build artifacts.
- **A public repository, this one included.** GitHub's API gives this repository's visibility as `public` (measured 2026-12-24 with `gh api`). On readings A and B it can be done, on C not. On B everyone who gets the owner's derived files also receives a licence to them, and Epic receives a perpetual and irrevocable one (EULA new, §3 and §5, both written about "Modified Code"; that they reach a mesh or a texture is an **inference**).
- **The repository's own licence never covers them.** On B the Licensed Technology may not end up "under any terms other than those of this Agreement" (EULA new, §6).
- **Content from Fab stays with Fab's terms.** It may be shared with collaborators in private and not given away on its own (Fab's summary). A character that wears a Fab outfit carries this limit.

## 3. Use outside Unreal Engine, pictures and films

- **Other engines and renderers: yes.** The EULA lets MetaHumans "be used across all engines and creative software, subject to applicable terms" (Licence page, "outside of Unreal Engine"). The new EULA's text neither repeats nor withdraws this; only reading C would limit them to Unreal Engine.
- **Pictures and films: yes, without royalty.** "Linear Products" include no Licensed Technology and need none to run; the EULA's own example is "Rendered Video Files" (EULA new, §17(a)). The Content License agrees: "You may freely Distribute Licensed Content incorporated into rendered linear media products" (Content, §3(b)). A documentation site and a portfolio fall under both.
- **Credits.** Where a product has credits, they carry Epic's two notices (EULA new, §9(a)).
- **The name.** The EULA "grants no rights in Epic's trademarks" (EULA new, §9(a)), so no page should use the MetaHuman name or logo as its own mark.
- **A build given to others** is a third case: the engine goes with it in object-code form, under an end user licence that disclaims warranties (EULA new, §4).

## 4. Limits that could touch this project

- **Training or testing AI.**
  - The new EULA has no clause on it: the words "training", "artificial" and "generative" do not occur in it (searched in the copy).
  - Epic's Licence page still forbids using characters to "train or test artificial intelligence, machine learning, deep learning, neural networks". It matches the clause removed on 30 October 2026, so it is probably out of date (**inference**). The careful course is to keep to it until Epic corrects the page.
  - The same answer allows "workflows that incorporate artificial intelligence technology". An agent that looks at a capture of the stage trains nothing.
  - The engine's MCP server logs that "You are responsible for ensuring your LLM provider does not use it" as training input, and cites Section 6(e) (`Plugins/Experimental/ModelContextProtocol/Source/ModelContextProtocol/Private/ModelContextProtocolServer.cpp:700`). The new EULA's Section 6 has no (e).
- **Fab content marked NoAI.** Such an asset "must not be used for generative AI data collection" ([Epic's Fab documentation](https://dev.epicgames.com/documentation/en-us/fab/licenses-and-pricing-in-fab)). Epic's own [MetaHuman Crowd Sample](https://www.fab.com/listings/5f481d73-afb1-4d94-ba6e-7cabf5d296fa) shows "Allows usage with AI: No". Each outfit pack's listing needs the same look before an agent works with it. What the mark means for an agent that only places an asset is not spelled out on the pages read.
- **Making many characters by script: offered by Epic.** Since 5.7 one can "automate and batch process nearly all editing and assembly operations", also "on a compute farm for offline processing" ([5.7 announcement](https://www.metahuman.com/releases/metahuman-5-7-is-now-available)). Epic calls `blocking = True` "the supported pattern for batch and commandlet contexts" ([Python scripting](https://dev.epicgames.com/documentation/metahuman/metahuman-creator-python-scripting-in-unreal-engine)). No limit on the number of characters was found.
  - **One clause that could bite:** the Terms forbid to "Use bot software or services to automate your use of Licensed Products" (Terms, §4, "Gameplay Integrity"). They also say "These Terms do not apply to Unreal Engine" (§1). Whether the cloud services count as the engine is not said; the scripts Epic ships speak for it.
- **An agent acting for the owner: allowed.** The licence may be exercised "through an AI Agent", and "You are responsible for the actions of any such AI Agent" (EULA new, §8(e)).
- **The sign-in is personal.** "You may not share your Epic Games Account credentials with others" (Terms, §2). So the owner signs in himself, and a collaborator uses an account of his own. Whether an agent that works in the owner's signed-in editor is one of the "others" is not said.
- **Seats.** None is needed below $10,000,000 of gross revenue in the last 12 months, for non-commercial use, or for making only pictures and films; "AI Agents acting for a User do not need their own Seats" (EULA new, §19).
- **Royalties.** 5% of a product's revenue above its first $1,000,000; none for a product that earns nothing directly, and none for pictures and films (EULA new, §17, §21 and §22).

## 5. What the cloud services add

- **No terms of their own were found.** The new EULA excludes "Epic's online services" (§8(b)), and the Terms do not contain the words "cloud" or "MetaHuman". The Terms cover services Epic provides, accounts and plugins among them, but not Unreal Engine (§1).
- **No promise of availability.** Under the Terms, "We may suspend, discontinue, replace, or limit access to Licensed Products" (§5). The EULA gives everything "as is" (§10).
- **No promise that results stay downloadable.** None was found, either way. As a sign of how services end: the web Creator "no longer accepts new users" ([Epic's fact page](https://www.metahuman.com/ai-info)), while characters made in it "are all still available" ([FAQ](https://www.metahuman.com/faq)).
- **Rate limits: none published, but the client expects some.** It reads HTTP 429 and 503 as "Busy" and 403 as "EulaNotAccepted" (`Plugins/MetaHuman/MetaHumanSDK/Source/MetaHumanSDKEditor/Private/Cloud/MetaHumanServiceRequest.cpp:236-270`), and tries three times with a limit of 300 s (`Plugins/MetaHuman/MetaHumanSDK/Config/DefaultMetaHumanSDK.ini`).
- **The EULA must be accepted.** The service can refuse an account that has not accepted it, as the 403 above shows. Under the old EULA Epic could withhold services until an amended text was accepted (EULA old, §8(a)).
- **What is sent.** The old EULA said "Epic does not retain your Cloud Input Data after it is processed" (§7(d)). The new one has no such clause, so what becomes of the shapes sent today is not stated.
- **Always online.** "Yes, an internet connection is required" ([FAQ](https://www.metahuman.com/faq)).

## 6. macOS and Linux

- **MetaHuman Creator: both.** It is "available on Linux and macOS in addition to Windows" since 5.7 ([5.7 announcement](https://www.metahuman.com/releases/metahuman-5-7-is-now-available)).
- **MetaHuman Animator: both, since 5.8** ([5.8 announcement](https://www.metahuman.com/news/metahuman-5-8-is-now-available)). The installed 5.9 plugin, which the Creator depends on, lists Win64, Linux and Mac (`Plugins/MetaHuman/MetaHumanAnimator/MetaHuman.uplugin`).
- **5.9 itself.** Its notes say of neither platform that support ended, and fix "a crash on Mac and Linux" in the Generator toolset. Markerless body capture stays "Windows only" ([5.9 release notes](https://dev.epicgames.com/documentation/metahuman/metahuman-5-9-release-notes-in-unreal-engine)). The Creator is still marked beta in its descriptor (`Plugins/MetaHuman/MetaHumanCharacter/MetaHumanCharacter.uplugin`).
- **Hardware.** Epic asks for "Recommended at least 16 physical, high performance cores with 32GB RAM" and "at least" an RTX 3070, RX 6800 XT or M2 Ultra with 8 GB of video memory; an M1 cannot draw strands ([hardware requirements](https://dev.epicgames.com/documentation/metahuman/metahuman-hardware-requirements-in-unreal-engine)). The M2 Max of this Mac lies below that list; the Radeon RX 7900 XT of the Linux PC lies above its AMD card (**comparison by model, not measured**).
- **Core Data on Linux.** Epic documents two ways to get it: the Launcher's options, and a source build, whose `Setup.sh` downloads it ([getting started](https://dev.epicgames.com/documentation/metahuman/getting-started-with-metahuman-creator-in-unreal-engine)). For Epic's precompiled Linux download, whether it holds the Core Data is not stated on the pages read. This bears on the choice of engine build in #2810.
- **The cloud on Linux.** No page treats the services differently by platform. The editor "must be signed in to an Epic account with MetaHuman Cloud access" ([Python scripting](https://dev.epicgames.com/documentation/metahuman/metahuman-creator-python-scripting-in-unreal-engine)). A sign-in without a display is not documented, so a Linux machine that only builds should fetch the finished assets from the private store (**judgement**).

## Not settled

1. **Do the EULA or the Content License's addendum cover a character made in the 5.9 editor?** It decides whether a public repository is possible at all.
2. **Are Core Data and the cloud's results "related content that Epic provides with Unreal Engine"**, and does a binary `.uasset` count as "source-code format"?
3. **Is the MetaHuman Content Addendum still worded as in October 2026?** Epic's change log for that agreement says restrictions specific to MetaHumans were deleted (**search snippet**, no date). The copy read, of September 2025, already lacks everything but the Unreal-only rule, so the entry probably describes an older edit (**inference**).
4. **Is the AI ban on the Licence page meant to stand** after updates 22 and 23?

**One question to Epic would answer the first two**: may MetaHuman characters assembled in 5.9 with Core Data and the cloud services be published as `.uasset` files in a public repository, with the EULA beside them? The Licence page offers a contact for legal terms.

**What the owner should read himself**, signed in to his Epic account:

- The [Unreal Engine EULA](https://www.unrealengine.com/eula/unreal): §1 to §3, §5, §6, §8, §17 and §19, checking the date at its top against 10 December 2026.
- The [Epic Content License Agreement](https://www.unrealengine.com/eula/content): §3, §4 and the MetaHuman Content Addendum.
- The [change log of the EULA](https://www.unrealengine.com/eula-change-log/unreal) and [of the Content License](https://www.unrealengine.com/eula-change-log/content).
- The [Fab EULA](https://www.fab.com/eula) for each outfit or motion pack; only its summary could be read here.
