#include "Stage/MeasuredPicture.h"

#include "Score/PlaybackSource.h"
#include "Screens/ScreenUses.h"

namespace Perihelion
{
	namespace
	{
		/**
		 * Whether two sources show the same pictures at a moment of their clock. A Score that was changed is
		 * another source, and mostly shows what it did: to ask it for its uses costs little against measuring them.
		 */
		bool DoShowTheSame(const IPlaybackSource* const One, const IPlaybackSource* const Other, const FShowClock& Clock)
		{
			if (One == Other || One == nullptr || Other == nullptr)
			{
				return One == Other;
			}

			const TOptional<TArray<FPlayedUse>> Uses = One->UsesAt(Clock);

			return Uses && Uses == Other->UsesAt(Clock);
		}
	}

	FPanelsLight FMeasuredPicture::Of(const FShowFrame& Frame)
	{
		if (!Light || Frame.Show.Clock != Clock || Frame.Show.Screens != Show || Frame.ScreenUses != Uses || !DoShowTheSame(Frame.Show.Source.Get(), Source.Get(), Clock))
		{
			Clock = Frame.Show.Clock;
			Show = Frame.Show.Screens;
			Source = Frame.Show.Source;
			Uses = Frame.ScreenUses;
			Light = ScreenUses::LightOver(Frame.Show, Uses, Clock.Beat);
		}

		// The one asked last is kept, so that one that was played before it is let go.
		Source = Frame.Show.Source;

		return *Light;
	}
}
