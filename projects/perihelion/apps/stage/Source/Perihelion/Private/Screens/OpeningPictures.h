#pragma once

#include "ScreenContent.h"
#include "ShowFrame.h"

/**
 * What the opening puts on the screens (`projects/perihelion/docs/design-sheet.md`, decision 26): the perihelion the
 * stage is named after. A spark burns in the dark, a light on a long orbit falls toward it, closer and faster with
 * every turn; the sun rises where it fell, and the name comes up before it letter by letter and stays when all else has
 * gone dark. The sky and the risen sun reach over every LED face; the spark and the name are on the LED wall alone,
 * since a panel before or above it would show a piece of them. Every picture is one of the generators' and hangs on the
 * opening's beat alone.
 */
namespace Perihelion::OpeningPictures
{
	/**
	 * The layers at a beat of the opening (`FScreenState::OpeningBeat`) on every face but the LED wall, the lowest
	 * first; never none.
	 */
	TArray<FScreenLayer> LayersAt(const FScreenState& Screens, double Beat);

	/**
	 * The layers on the LED wall at a beat of the opening, the lowest first: the same sky, dimmed behind the name.
	 */
	TArray<FScreenLayer> WallAt(const FScreenState& Screens, double Beat);

	/**
	 * The sparks of the hit, which still fly over the show's own picture on the first beats after the opening. None
	 * once that is over.
	 */
	TArray<FScreenLayer> RingAt(double Beat);

	/**
	 * The name on the LED wall as it flies toward the audience with the hit. None once it is gone.
	 */
	TArray<FScreenLayer> FlightAt(const FScreenState& Screens, double Beat);

	/**
	 * How much of its light the picture behind a name keeps at a beat, 0 to 1, while the name comes up, stands and
	 * flies: the more letters it has, the smaller they are and the darker the picture.
	 */
	double BehindNameAt(const FScreenState& Screens, double Beat);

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
