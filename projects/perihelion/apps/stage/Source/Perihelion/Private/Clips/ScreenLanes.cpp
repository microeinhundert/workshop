#include "Clips/ScreenLanes.h"

#include "Algo/Sort.h"
#include "Algo/Transform.h"
#include "Algo/Unique.h"

#include "Clips/ClipMusic.h"
#include "Stage/DeskMoment.h"

namespace Perihelion
{
	namespace
	{
		/**
		 * What the dearest picture of a Clip draws a texel, which no panel exceeds: each shows one of them.
		 */
		int32 DearestIn(const FScreenClip& Clip)
		{
			int32 Dearest = 0;

			for (const FPreparedPicture& Picture : Clip.Sets ? Clip.Sets->Pictures() : TConstArrayView<FPreparedPicture>())
			{
				Dearest = FMath::Max(Dearest, Picture.Cost);
			}

			return Dearest;
		}
	}

	FScreenLanes::FScreenLanes(const TConstArrayView<FScreenLane> InLanes)
	{
		for (const FScreenLane& Clips : InLanes)
		{
			TArray<FClipTiming> Timings;
			Algo::Transform(Clips, Timings, &FScreenClip::Timing);
			Lanes.Add({.Times = FLaneTimes(Timings), .Clips = Clips});
		}
	}

	TArray<FShownPicture> FScreenLanes::ShownAt(const double Beat) const
	{
		TArray<FShownPicture> Shown;

		for (int32 Lane = 0; Lane < Lanes.Num(); ++Lane)
		{
			const int32 Playing = Lanes[Lane].Times.PlayingAt(Beat);

			if (Playing == INDEX_NONE)
			{
				continue;
			}

			const FStandingClip& Standing = Lanes[Lane].Times[Playing];
			const FScreenClip& Clip = Lanes[Lane].Clips[Playing];
			const bool bFadesIn = Standing.IsFadingIn(Beat);

			if (bFadesIn && Standing.bFadesFromBefore)
			{
				LayBefore(Lane, Playing, Standing.FadedIn(Beat), Shown);
			}

			const TConstArrayView<FPreparedPicture> Pictures = Clip.Sets ? Clip.Sets->Pictures() : TConstArrayView<FPreparedPicture>();

			for (int32 Entry = 0; Entry < Pictures.Num(); ++Entry)
			{
				Lay({.Lane = Lane, .Clip = Playing, .Entry = Entry, .Panels = Pictures[Entry].Laid.Panels, .Crossing = bFadesIn ? Clip.Crossing : EScreenCrossing::Cross, .Crossed = bFadesIn ? Standing.FadedIn(Beat) : Standing.LeftByFadeOut(Beat)}, Shown);
			}
		}

		return Shown;
	}

	TArray<FPlayedUse> FScreenLanes::UsesAt(const double Beat, const FClipMusic& Music, const FScreenDrawings& Drawings) const
	{
		TArray<FPlayedUse> Uses;

		for (FShownPicture& Shown : ShownAt(Beat))
		{
			const FClipReading Reading = Music.ReadingOf(Lanes[Shown.Lane].Times[Shown.Clip], Beat);
			FScreenUse Use = PictureOf(Shown).Laid.At({.Presets = Music.Colors(), .Palette = *Reading.Palette, .Clock = Reading.Clock}, {Reading.Palette->Secondary, Reading.Palette->Primary}, Drawings);
			Use.Panels = MoveTemp(Shown.Panels);
			Use.Crossing = Shown.Crossing;
			Use.Crossed = Shown.Crossed;
			Uses.Add({.Use = MoveTemp(Use), .Beat = Reading.Clock.Beat, .Level = Reading.Gain});
		}

		return Uses;
	}

	const FPreparedPicture& FScreenLanes::PictureOf(const FShownPicture& Shown) const
	{
		return Lanes[Shown.Lane].Clips[Shown.Clip].Sets->Pictures()[Shown.Entry];
	}

	const FClipPlace& FScreenLanes::ClipOf(const FShownPicture& Shown) const
	{
		return Lanes[Shown.Lane].Clips[Shown.Clip].Place;
	}

	int32 FScreenLanes::MostCostAt(const double Beat) const
	{
		int32 Most = 0;

		for (const FLane& Lane : Lanes)
		{
			const int32 Playing = Lane.Times.PlayingAt(Beat);

			if (Playing == INDEX_NONE)
			{
				continue;
			}

			const FStandingClip& Standing = Lane.Times[Playing];
			Most += DearestIn(Lane.Clips[Playing]) + (Standing.IsFadingIn(Beat) && Standing.bFadesFromBefore ? DearestIn(Lane.Clips[Playing - 1]) : 0);
		}

		return Most;
	}

	TArray<double> FScreenLanes::Changes() const
	{
		TArray<double> Beats;

		for (const FLane& Lane : Lanes)
		{
			for (int32 Clip = 0; Clip < Lane.Times.Num(); ++Clip)
			{
				const FStandingClip& Standing = Lane.Times[Clip];
				Beats.Append({Standing.Timing.StartBeat, Standing.Timing.StartBeat + Standing.Timing.FadeInBeats, Standing.EndBeat - Standing.Timing.FadeOutBeats, Standing.EndBeat});
			}
		}

		Algo::Sort(Beats);
		Beats.SetNum(Algo::Unique(Beats));

		return Beats;
	}

	void FScreenLanes::Lay(FShownPicture&& Picture, TArray<FShownPicture>& Shown)
	{
		if (Picture.Crossed <= 0.0 || Picture.Panels.IsEmpty())
		{
			return;
		}

		if (Picture.Crossed >= 1.0)
		{
			for (FShownPicture& Below : Shown)
			{
				Below.Panels.RemoveAll([&Picture](const FScreenUsePanel& Panel) {
					return Picture.Panels.ContainsByPredicate([&Panel](const FScreenUsePanel& Own) {
						return Own.Panel == Panel.Panel;
					});
				});
			}

			Shown.RemoveAll([](const FShownPicture& Below) {
				return Below.Panels.IsEmpty();
			});
		}

		Shown.Add(MoveTemp(Picture));
	}

	void FScreenLanes::LayBefore(const int32 Lane, const int32 Clip, const double FadedIn, TArray<FShownPicture>& Shown) const
	{
		const FPreparedScreens* const Coming = Lanes[Lane].Clips[Clip].Sets.Get();
		const FPreparedScreens* const Before = Lanes[Lane].Clips[Clip - 1].Sets.Get();
		const TConstArrayView<FPreparedPicture> Pictures = Before ? Before->Pictures() : TConstArrayView<FPreparedPicture>();

		for (int32 Entry = 0; Entry < Pictures.Num(); ++Entry)
		{
			FShownPicture Beneath{.Lane = Lane, .Clip = Clip - 1, .Entry = Entry};
			FShownPicture Alone{.Lane = Lane, .Clip = Clip - 1, .Entry = Entry, .Crossing = EScreenCrossing::Cross, .Crossed = 1.0 - FadedIn};

			for (const FScreenUsePanel& Panel : Pictures[Entry].Laid.Panels)
			{
				(Coming && Coming->Covers(Panel.Panel) ? Beneath : Alone).Panels.Add(Panel);
			}

			Lay(MoveTemp(Beneath), Shown);
			Lay(MoveTemp(Alone), Shown);
		}
	}
}
