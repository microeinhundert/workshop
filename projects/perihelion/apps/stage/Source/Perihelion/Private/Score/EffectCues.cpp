#include "Score/EffectCues.h"

#include "Score/Envelope.h"

namespace Perihelion::EffectCues
{
	namespace
	{
		/**
		 * The time the fireballs take from the burst to their height, seconds.
		 */
		constexpr double FlameRiseSeconds = 0.19;

		/**
		 * How long the built-in show keeps a flame unit's valve open, seconds.
		 */
		constexpr double FlameShotSeconds = 0.55;

		/**
		 * When after a burst of that length the fireballs start going out, seconds.
		 */
		constexpr double FlameFadeStartSeconds = 0.54;

		/**
		 * When after it they are out, seconds.
		 */
		constexpr double FlameFadeEndSeconds = 1.06;

		/**
		 * A cue that was not fired, which runs for a time once it is, its valve open for another, seconds.
		 */
		FEffectCue Waiting(const double DurationSeconds, const double ValveSeconds)
		{
			return FEffectCue{.DurationSeconds = DurationSeconds, .Elapsed = -1.0, .ValveSeconds = ValveSeconds};
		}
	}

	FEffectsState Unfired()
	{
		FEffectsState Effects;
		Effects.Flames = Waiting(1.9, FlameShotSeconds);
		Effects.Sparks = Waiting(1.51, 0.5);
		Effects.Jets = Waiting(4.4, 2.0);
		Effects.SmokeColumns = Waiting(8.0, 8.0);
		Effects.SmokeBed = Waiting(12.0, 12.0);
		// A cannon's tank empties at once; they are armed for the cue and no longer.
		Effects.Confetti = Waiting(1.0, 0.2);
		// What the twelve cannons throw together: 10 kg of tissue and film.
		Effects.ConfettiPieces = 500000;

		return Effects;
	}

	FEffectCue FiredAt(FEffectCue Cue, const double Seconds, const double StartSeconds)
	{
		Cue.StartSeconds = StartSeconds;
		Cue.Elapsed = Seconds - StartSeconds;
		Cue.bIsRunning = Cue.Elapsed >= 0.0 && Cue.Elapsed < Cue.DurationSeconds;

		return Cue;
	}

	double FlameLevelOf(const FEffectsState& Effects)
	{
		const double Elapsed = Effects.Flames.Elapsed;

		if (Effects.KeptFlameLevel)
		{
			return Elapsed >= 0.0 && Elapsed < Effects.Flames.ValveSeconds ? *Effects.KeptFlameLevel : 0.0;
		}

		const double Longer = Effects.Flames.ValveSeconds - FlameShotSeconds;

		return Envelope::Fade(Elapsed, 0.0, FlameRiseSeconds) * (1.0 - Envelope::Fade(Elapsed, FlameFadeStartSeconds + Longer, FlameFadeEndSeconds + Longer));
	}
}
