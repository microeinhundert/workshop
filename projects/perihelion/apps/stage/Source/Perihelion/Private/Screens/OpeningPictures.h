#pragma once

#include "ScreenContent.h"
#include "ShowFrame.h"

/**
 * What the opening puts on the screens (`projects/perihelion/docs/design-sheet.md`, decision 26): the perihelion the
 * stage is named after. A light on a long orbit falls toward its sun, closer and faster with every turn; the sun rises
 * where it fell, and the name comes up before it letter by letter and stays when all else has gone dark. Every picture
 * is one of the generators' and hangs on the opening's beat alone.
 */
namespace Perihelion::OpeningPictures
{
	/**
	 * The layers at a beat of the opening (`FScreenState::OpeningBeat`), the lowest first; never none.
	 */
	TArray<FScreenLayer> LayersAt(const FScreenState& Screens, double Beat);

	/**
	 * What still flies over the show's own picture on the first beats after it: the name, toward the audience and gone,
	 * and the sparks of the hit. None once that is over.
	 */
	TArray<FScreenLayer> RingAt(const FScreenState& Screens, double Beat);

	/**
	 * How far the light has fallen by a beat, in turns round the sun from the far end of its orbit; a whole and a half
	 * number is the far end and the near one.
	 */
	double TurnsAt(double Beat);

	/**
	 * How strongly a letter of the name shows at a beat, 0 to 1, by its place among so many: it only ever rises.
	 */
	double LetterAt(double Beat, int32 Letter, int32 LetterCount);
}
