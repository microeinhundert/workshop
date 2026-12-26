#include "Stage/MeasuredPicture.h"

#include "Screens/ScreenUses.h"

namespace Perihelion
{
	FLinearColor FMeasuredPicture::Of(const FShowFrame& Frame)
	{
		if (!Light || Frame.Show.Clock != Clock || Frame.Show.Screens != Show || Frame.ScreenUses != Uses)
		{
			Clock = Frame.Show.Clock;
			Show = Frame.Show.Screens;
			Uses = Frame.ScreenUses;
			Light = ScreenUses::MeanOver(Frame.Show, Uses, Clock.Beat);
		}

		return *Light;
	}
}
