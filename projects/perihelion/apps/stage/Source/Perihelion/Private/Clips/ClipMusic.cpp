#include "Clips/ClipMusic.h"

#include "Algo/BinarySearch.h"

#include "Score/MeasuredMusic.h"

namespace Perihelion
{
	FClipMusic::FClipMusic(TSharedRef<const FMeasuredMusic> InMusic, FColorPresets InColors, TArray<FPaletteChange> InPalettes) : Music(MoveTemp(InMusic)), NamedColors(MoveTemp(InColors)), Palettes(MoveTemp(InPalettes))
	{
		check(!Palettes.IsEmpty());
	}

	FClipReading FClipMusic::ReadingOf(const FStandingClip& Clip, const double Beat) const
	{
		return {
			.Clock = ClockOf(Clip.Timing, Beat),
			.SinceStart = Music->TrackSecondsAt(Beat) - Music->TrackSecondsAt(Clip.Timing.StartBeat - Clip.Timing.OffsetBeats),
			.Gain = GainOf(Clip.Timing, Beat),
			// An act has whole beats, so the last whole one before
			// its end lies in the act that plays just before that.
			.Palette = &PaletteAt(Beat < Clip.EndBeat ? Beat : FMath::CeilToDouble(Clip.EndBeat) - 1.0),
		};
	}

	const FShowPalette& FClipMusic::PaletteAt(const double Beat) const
	{
		return Palettes[FMath::Max(Algo::UpperBoundBy(Palettes, Beat, &FPaletteChange::Beat) - 1, 0)].Palette;
	}

	const FColorPresets& FClipMusic::Colors() const
	{
		return NamedColors;
	}

	double FClipMusic::GainOf(const FClipTiming& Clip, const double Beat) const
	{
		if (const FStrikeReaction* const Strike = Clip.Reaction.TryGet<FStrikeReaction>())
		{
			return Music->StrikeAt(Strike->Onset, Strike->RingBeats, Clip.StartBeat + Clip.LengthBeats, Beat);
		}

		if (const FEnergyReaction* const Energy = Clip.Reaction.TryGet<FEnergyReaction>())
		{
			return FMath::Lerp(Energy->QuietLevel, Energy->LoudLevel, Music->EnergyAt(Beat));
		}

		return 1.0;
	}

	FPhaserClock FClipMusic::ClockOf(const FClipTiming& Clip, const double Beat) const
	{
		const double Began = Clip.StartBeat - Clip.OffsetBeats;
		FPhaserClock Clock{.Beat = Beat - Began};

		if (const FStepReaction* const Step = Clip.Reaction.TryGet<FStepReaction>())
		{
			Clock.Steps = Music->StepsAt(Step->Onset, Began, Beat);
			Clock.StepsAt = [&Measured = *Music, Onset = Step->Onset, Began](const double On) {
				return Measured.StepsAt(Onset, Began, Began + On);
			};
		}

		return Clock;
	}
}
