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
			.BeatSeconds = Music->BeatSecondsAt(Beat),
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
		const FStepReaction* const Step = Clip.Reaction.TryGet<FStepReaction>();

		return {
			.Beat = Beat - Clip.StartBeat + Clip.OffsetBeats,
			.Steps = Step ? Music->StepsAt(Step->Onset, Clip.StartBeat - Clip.OffsetBeats, Beat) : TOptional<int32>(),
		};
	}
}
