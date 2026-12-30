# The design sheet: the Opening's name

The artist's name in the [Opening](opening.md), from beat 40.2 to the dark (decision 26).

- **The name** is drawn from its letters' outlines, so it is sharp from every View. It stands right across the ring in capitals, in the white (1, .96, .91) at .2 of the panels' white, and no lamp or laser crosses it. The lens adds no glare while it stands: bloom and flares go in the quarter of a beat before it strikes and are back with the hit (`Opening::GlareAt`), so nothing glows round a letter.
  - **It takes** .945 of the wall's width, at most .47 of half its height each way, so that the performer's head hides no letter from any View, and one line wherever that gives an em of .28 of that half height, else up to eight.
  - **It is there** whole from its first light, stands within half a second and grows by 4.5 % at the most. The ring's fire darkens by .72 behind it, so no letter glows and each is read. It goes dark with everything for the last beat and does not come back.
  - **It reads** as it is written: joined, marked and from right to left where its script is. With no artist it is PERIHELION, the stage's own. A name has 120 characters at most.
  - **No letter has an em over .72 of half the wall's height**, so a name of one sign is as large as that sign is beside others, and fills no wall.
  - **It is drawn beside the game**, so the Show starts at once. A name that is not drawn by its beat gives way to PERIHELION, and the log says so.
  - **A letter no typeface has** is left out, and the log names it. Hebrew, Indian scripts and emoji are among them. Where nothing is left, PERIHELION stands there.
- **The typeface is Roboto Flex, the Launcher's own**, extra bold (800) and as wide as it goes (151), at its largest optical size (144) and in its own spacing. The package [`packages/typeface`](../../packages/typeface/README.md) holds the file, where it is from and its licence, and `Typefaces.h` names it first. The Generator brings it and those below into `Content/` (step `Typefaces`). A packaged stage carries them, and the licence in `Content/Licenses/`.
  - **Every letter reads apart:** no two stand closer than .06 em (`Typefaces::ClearOnTheWall`), four pixels of the wall in a word of ten letters and over one in the longest names.
  - **What it covers:** Latin, Greek and Cyrillic, 826 characters. The engine's own fonts, from `<Engine>/Engine/Content/Slate/Fonts/`, set the rest, each asked in this order for a letter the ones before it lack. All four licences let a packaged stage carry the font:

    | Font                            | Sets                      | Bytes     | Licence and copyright                                                                             |
    | ------------------------------- | ------------------------- | --------- | ------------------------------------------------------------------------------------------------- |
    | `Roboto-BoldCondensed.ttf`      | Old and rare Cyrillic     | 161,308   | Apache 2.0, `<Engine>/Engine/Source/ThirdParty/Licenses/ROBOTO_License.txt`. Google 2011          |
    | `NotoNaskhArabicUI-Regular.ttf` | Arabic                    | 146,548   | SIL Open Font License 1.1, stated in the font, `Noto_License.txt` in the same folder. Google 2013 |
    | `NotoSansThai-Regular.ttf`      | Thai                      | 39,128    | SIL Open Font License 1.1, stated in the font. Google 2016                                        |
    | `DroidSansFallback.ttf`         | Chinese, Japanese, Korean | 3,939,852 | Apache 2.0, stated in the font. Google 2006                                                       |
