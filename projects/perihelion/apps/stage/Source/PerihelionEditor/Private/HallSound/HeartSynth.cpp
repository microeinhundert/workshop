#include "HallSound/HeartSynth.h"

namespace Perihelion::HeartSynth
{
	namespace
	{
		/**
		 * The tone the struck skin settles on, Hz: low enough to be felt, and not below what a hall's PA plays.
		 */
		constexpr double Tone = 46.0;

		/**
		 * How far above it the tone begins, Hz.
		 */
		constexpr double Fall = 74.0;

		/**
		 * How fast the tone falls, seconds to a third of the way left.
		 */
		constexpr double FallSeconds = 0.035;

		/**
		 * How fast it dies away, seconds to a third.
		 */
		constexpr double DecaySeconds = 0.13;

		/**
		 * How fast it comes, seconds: soft, as through a body, and at once to the eye.
		 */
		constexpr double AttackSeconds = 0.005;

		/**
		 * How long the last of it takes to go to nothing, seconds.
		 */
		constexpr double ReleaseSeconds = 0.08;

		/**
		 * How hard the tone is driven: what it bends adds overtones, by
		 * which loudspeakers too small for the tone itself still tell it.
		 */
		constexpr double Drive = 2.2;
	}

	TArray<float> Samples()
	{
		const int32 Frames = FMath::RoundToInt32(Seconds * SampleRate);
		TArray<double> Beat;
		Beat.Reserve(Frames);
		double Loudest = 0.0;

		for (int32 Frame = 0; Frame < Frames; ++Frame)
		{
			const double At = static_cast<double>(Frame) / SampleRate;
			const double Turns = Tone * At + Fall * FallSeconds * (1.0 - FMath::Exp(-At / FallSeconds));
			const double Come = 1.0 - FMath::Exp(-At / AttackSeconds);
			const double Gone = FMath::SmoothStep(0.0, ReleaseSeconds, static_cast<double>(Frames - 1 - Frame) / SampleRate);
			const double Level = Come * Gone * FMath::Exp(-At / DecaySeconds);
			const double Sample = FMath::Tanh(Drive * FMath::Sin(UE_DOUBLE_TWO_PI * Turns) * Level);
			Beat.Add(Sample);
			Loudest = FMath::Max(Loudest, FMath::Abs(Sample));
		}

		TArray<float> Samples;
		Samples.Reserve(Frames);

		for (const double Sample : Beat)
		{
			Samples.Add(static_cast<float>(Peak * Sample / Loudest));
		}

		return Samples;
	}
}
