#include "Venue/ScreenPicture.h"

namespace Perihelion
{
	FScreenPicture FScreenPicture::Of(const FShowFrame& Frame)
	{
		const FShowClock& Clock = Frame.PictureClock();

		return {.Beat = Clock.Beat, .PhraseBeat = Clock.PhraseBeat, .Act = Clock.Act, .Screens = Frame.Show.Screens, .Source = Frame.Show.Source, .Uses = Frame.ScreenUses, .Rails = Frame.Rails, .Flown = Frame.Flown};
	}
}
