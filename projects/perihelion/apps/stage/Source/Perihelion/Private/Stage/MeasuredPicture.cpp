#include "Stage/MeasuredPicture.h"

#include "Screens/ScreenUses.h"

namespace Perihelion
{
	FPanelsLight FMeasuredPicture::Of(const FShowFrame& Frame)
	{
		if (!Light || Frame.Show.Clock != Clock || Frame.Show.Screens != Show || Frame.Show.Source != Source || Frame.ScreenUses != Uses)
		{
			Clock = Frame.Show.Clock;
			Show = Frame.Show.Screens;
			Source = Frame.Show.Source;
			Uses = Frame.ScreenUses;
			Light = ScreenUses::LightOver(Frame.Show, Uses, Clock.Beat);
		}

		return *Light;
	}
}
