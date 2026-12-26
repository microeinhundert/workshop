#include "Venue/ScreenPicture.h"

namespace Perihelion
{
	FScreenPicture FScreenPicture::Of(const FShowFrame& Frame)
	{
		const FShowClock& Clock = Frame.PictureClock();

		return {.Beat = Clock.Beat, .PhraseBeat = Clock.PhraseBeat, .Act = Clock.Act, .Screens = Frame.Show.Screens, .Uses = Frame.ScreenUses, .Rails = Frame.Rails, .Flown = Frame.Flown};
	}
}
