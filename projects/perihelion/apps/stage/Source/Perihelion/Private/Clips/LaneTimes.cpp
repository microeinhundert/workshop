#include "Clips/LaneTimes.h"

#include "Algo/BinarySearch.h"

namespace Perihelion
{
	namespace
	{
		/**
		 * How far apart two beats of a Lane are that are not one, at least (**one-beat**).
		 */
		constexpr double BeatTolerance = 0.002;
	}

	bool FStandingClip::IsFadingIn(const double Beat) const
	{
		return Beat < Timing.StartBeat + Timing.FadeInBeats;
	}

	double FStandingClip::FadedIn(const double Beat) const
	{
		return (Beat - Timing.StartBeat) / Timing.FadeInBeats;
	}

	double FStandingClip::LeftByFadeOut(const double Beat) const
	{
		return Timing.FadeOutBeats > 0.0 ? FMath::Min((EndBeat - Beat) / Timing.FadeOutBeats, 1.0) : 1.0;
	}

	FLaneTimes::FLaneTimes(const TConstArrayView<FClipTiming> Timings)
	{
		Clips.Reserve(Timings.Num());

		for (const FClipTiming& Timing : Timings)
		{
			if (!Clips.IsEmpty() && Timing.StartBeat - Clips.Last().EndBeat < BeatTolerance)
			{
				Clips.Last().EndBeat = Timing.StartBeat;
			}

			const bool bFadesFromBefore = !Clips.IsEmpty() && Clips.Last().EndBeat == Timing.StartBeat && Clips.Last().Timing.FadeOutBeats == 0.0;
			Clips.Add({.Timing = Timing, .EndBeat = Timing.StartBeat + Timing.LengthBeats, .bFadesFromBefore = bFadesFromBefore});
		}
	}

	int32 FLaneTimes::Num() const
	{
		return Clips.Num();
	}

	const FStandingClip& FLaneTimes::operator[](const int32 Clip) const
	{
		return Clips[Clip];
	}

	int32 FLaneTimes::PlayingAt(const double Beat) const
	{
		const int32 Started = Algo::UpperBoundBy(Clips, Beat, [](const FStandingClip& Each) {
			return Each.Timing.StartBeat;
		}) - 1;

		return Clips.IsValidIndex(Started) && Beat < Clips[Started].EndBeat ? Started : INDEX_NONE;
	}

	double FLaneTimes::ShownUntil(const int32 Clip) const
	{
		const FStandingClip* const Next = Clips.IsValidIndex(Clip + 1) ? &Clips[Clip + 1] : nullptr;

		return Next && Next->bFadesFromBefore ? Next->Timing.StartBeat + Next->Timing.FadeInBeats : Clips[Clip].EndBeat;
	}
}
