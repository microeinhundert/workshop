#include "Score/MeasuredMusic.h"

#include "Algo/BinarySearch.h"

namespace Perihelion
{
	namespace
	{
		/**
		 * How far a sound may lie after the start of a clock, or before an end, and still count as on it, seconds.
		 */
		constexpr double OnsetTolerance = 0.01;
	}

	FMeasuredMusic::FMeasuredMusic(FMeasured InMeasured) : Measured(MoveTemp(InMeasured))
	{
		check(!Measured.Anchors.IsEmpty() && Measured.Energy.Num() >= 2 && Measured.LengthSeconds > 0.0);

		for (const FMeasuredOnset& Onset : Measured.Onsets)
		{
			const int32 Anchor = FMath::Max(Algo::UpperBoundBy(Measured.Anchors, Onset.Seconds, &FGridAnchor::Seconds) - 1, 0);
			const FGridAnchor& From = Measured.Anchors[Anchor];
			const double Beat = From.Beat + (Onset.Seconds - From.Seconds) / BeatSecondsFrom(Anchor);
			Strokes[static_cast<int32>(Onset.Kind)].Add({.Seconds = Onset.Seconds, .Beat = Beat, .Strength = Onset.Strength});
		}
	}

	const FString& FMeasuredMusic::Track() const
	{
		return Measured.Track;
	}

	double FMeasuredMusic::TrackSecondsAt(const double Beat) const
	{
		const int32 Anchor = AnchorAt(Beat);
		const FGridAnchor& From = Measured.Anchors[Anchor];

		return From.Seconds + (Beat - From.Beat) * BeatSecondsFrom(Anchor);
	}

	TArray<FTempoChange> FMeasuredMusic::Tempos() const
	{
		TArray<FTempoChange> Changes;

		for (int32 Anchor = 0; Anchor < Measured.Anchors.Num(); ++Anchor)
		{
			Changes.Add({.Beat = Measured.Anchors[Anchor].Beat, .Tempo = 60.0 / BeatSecondsFrom(Anchor)});
		}

		return Changes;
	}

	double FMeasuredMusic::ShowSeconds() const
	{
		return Measured.LengthSeconds - TrackSecondsAt(0.0);
	}

	double FMeasuredMusic::StrikeAt(const EOnset Kind, const double RingBeats, const double EndBeat, const double Beat) const
	{
		const TConstArrayView<FStroke> Struck = StrokesOf(Kind);

		if (Struck.IsEmpty())
		{
			return 1.0;
		}

		const double Last = TrackSecondsAt(EndBeat) - OnsetTolerance;
		double Highest = 0.0;

		for (int32 Index = Algo::UpperBoundBy(Struck, Beat, &FStroke::Beat) - 1; Index >= 0; --Index)
		{
			const double Left = 1.0 - (Beat - Struck[Index].Beat) / RingBeats;

			// None before it can have more left, however strong it was: a fast hi-hat rings on from a hundred at once.
			if (Left <= Highest)
			{
				break;
			}

			if (Struck[Index].Seconds < Last)
			{
				Highest = FMath::Max(Highest, Struck[Index].Strength * Left);
			}
		}

		return Highest;
	}

	int32 FMeasuredMusic::StepsAt(const EOnset Kind, const double ClockStart, const double Beat) const
	{
		const TConstArrayView<FStroke> Struck = StrokesOf(Kind);
		const int32 Before = Algo::UpperBoundBy(Struck, TrackSecondsAt(ClockStart) + OnsetTolerance, &FStroke::Seconds);
		const int32 UpToNow = Algo::UpperBoundBy(Struck, TrackSecondsAt(Beat), &FStroke::Seconds);

		return FMath::Max(UpToNow - Before, 0);
	}

	double FMeasuredMusic::EnergyAt(const double Beat) const
	{
		const TArray<double>& Energy = Measured.Energy;
		const double Along = FMath::Clamp(TrackSecondsAt(Beat) / Measured.LengthSeconds * (Energy.Num() - 1), 0.0, Energy.Num() - 1.0);
		const int32 Lower = FMath::Min(FMath::FloorToInt32(Along), Energy.Num() - 2);

		return FMath::Lerp(Energy[Lower], Energy[Lower + 1], Along - Lower);
	}

	TConstArrayView<FMeasuredMusic::FStroke> FMeasuredMusic::StrokesOf(const EOnset Kind) const
	{
		return Strokes[static_cast<int32>(Kind)];
	}

	int32 FMeasuredMusic::AnchorAt(const double Beat) const
	{
		return FMath::Max(Algo::UpperBoundBy(Measured.Anchors, Beat, &FGridAnchor::Beat) - 1, 0);
	}

	double FMeasuredMusic::BeatSecondsFrom(const int32 Anchor) const
	{
		if (!Measured.Anchors.IsValidIndex(Anchor + 1))
		{
			return 60.0 / Measured.Tempo;
		}

		const FGridAnchor& From = Measured.Anchors[Anchor];
		const FGridAnchor& To = Measured.Anchors[Anchor + 1];

		return (To.Seconds - From.Seconds) / (To.Beat - From.Beat);
	}
}
