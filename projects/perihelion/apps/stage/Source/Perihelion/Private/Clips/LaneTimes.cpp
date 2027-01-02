#include "Clips/LaneTimes.h"

#include "Algo/BinarySearch.h"

#include "Score/Envelope.h"

namespace Perihelion
{
	namespace
	{
		/**
		 * How far apart two beats of a Lane are that are not one, at least (**one-beat**).
		 */
		constexpr double BeatTolerance = 0.002;

		/**
		 * How far a fade of some beats has come so many after it began, 0 to 1 (**fade-ramp**).
		 */
		double WayAt(const double Since, const double FadeBeats, const double RampBeats)
		{
			return Envelope::EvenMove(Since, 0.0, FadeBeats, FMath::Min(RampBeats, FadeBeats / 2.0));
		}
	}

	bool FStandingClip::IsFadingIn(const double Beat) const
	{
		return Beat < Timing.StartBeat + Timing.FadeInBeats;
	}

	double FStandingClip::FadedIn(const double Beat) const
	{
		return WayAt(Beat - Timing.StartBeat, Timing.FadeInBeats, Timing.FadeRampBeats);
	}

	double FStandingClip::LeftByFadeOut(const double Beat) const
	{
		return EndBeat - Beat < Timing.FadeOutBeats ? WayAt(EndBeat - Beat, Timing.FadeOutBeats, Timing.FadeRampBeats) : 1.0;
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
