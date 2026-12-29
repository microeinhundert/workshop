#include "HallSound/OpeningBedSynth.h"

namespace Perihelion::OpeningBedSynth
{
	namespace
	{
		/**
		 * The drone's tone, Hz: the one the heart's beat settles on, so the two are one sound.
		 */
		constexpr double Tone = 46.0;

		/**
		 * How long the bed's cut into the dark takes, seconds: short of a click, and gone within the picture's frame.
		 */
		constexpr double CutSeconds = 0.008;

		/**
		 * How long the hit lasts at the most, seconds.
		 */
		constexpr double HitSeconds = 3.6;

		/**
		 * A noise that is the same every time: a generator of the simplest kind, whose numbers depend on nothing but
		 * its start.
		 */
		class FNoise
		{
		public:
			/**
			 * A noise that starts at a number.
			 */
			explicit FNoise(const uint32 Seed) : State(Seed)
			{
			}

			/**
			 * The next sample, -1 to 1.
			 */
			double Next()
			{
				State = State * 1664525u + 1013904223u;

				return static_cast<double>(State >> 8) / 8388608.0 - 1.0;
			}

		private:
			/**
			 * Where it stands.
			 */
			uint32 State;
		};

		/**
		 * A filter that lets a band of tones through, whose middle may move from sample to sample.
		 */
		class FBand
		{
		public:
			/**
			 * The next sample of what passes round a tone, Hz, the narrower the higher the sharpness.
			 */
			double Next(const double Sample, const double Middle, const double Sharpness)
			{
				const double Turn = 2.0 * FMath::Sin(UE_DOUBLE_PI * Middle / SampleRate);
				Low += Turn * Passed;
				const double High = Sample - Low - Passed / Sharpness;
				Passed += Turn * High;

				return Passed;
			}

		private:
			/**
			 * What is below the band.
			 */
			double Low = 0.0;

			/**
			 * What is in it.
			 */
			double Passed = 0.0;
		};

		/**
		 * A filter that keeps what is below a tone, or what is above it, gently.
		 */
		class FSlope
		{
		public:
			/**
			 * The next sample of what is below a tone, Hz.
			 */
			double Below(const double Sample, const double Edge)
			{
				Kept += (1.0 - FMath::Exp(-UE_DOUBLE_TWO_PI * Edge / SampleRate)) * (Sample - Kept);

				return Kept;
			}

			/**
			 * The next sample of what is above it.
			 */
			double Above(const double Sample, const double Edge)
			{
				return Sample - Below(Sample, Edge);
			}

		private:
			/**
			 * What is below the tone.
			 */
			double Kept = 0.0;
		};

		/**
		 * A tone whose pitch may move from sample to sample without a break.
		 */
		class FTone
		{
		public:
			/**
			 * The next sample at a pitch, Hz.
			 */
			double Next(const double Pitch)
			{
				Turns = FMath::Frac(Turns + Pitch / SampleRate);

				return FMath::Sin(UE_DOUBLE_TWO_PI * Turns);
			}

		private:
			/**
			 * How far through its swing it is, 0 to 1.
			 */
			double Turns = 0.0;
		};

		/**
		 * How far a moment is on the way from one to another, 0 to 1, eased at both ends.
		 */
		double Way(const double At, const double From, const double To)
		{
			return FMath::SmoothStep(From, To, At);
		}

		/**
		 * The throb of a pulse some way through its beat, 0 to 1: it comes fast, though not at once, and dies away
		 * before the next.
		 */
		double Throb(const double Through)
		{
			return FMath::Exp(-3.0 * Through) * (1.0 - FMath::Exp(-Through / 0.04));
		}

		/**
		 * Brings samples to a loudest one, as floats.
		 */
		TArray<float> AtPeak(const TConstArrayView<double> Computed, const double Peak)
		{
			double Loudest = 0.0;

			for (const double Sample : Computed)
			{
				Loudest = FMath::Max(Loudest, FMath::Abs(Sample));
			}

			TArray<float> Samples;
			Samples.Reserve(Computed.Num());

			for (const double Sample : Computed)
			{
				Samples.Add(static_cast<float>(Peak * Sample / Loudest));
			}

			return Samples;
		}
	}

	TArray<float> Bed(const OpeningSound::FMarks& Marks)
	{
		const int32 Frames = FMath::RoundToInt32(Marks.Hit * SampleRate);
		const int32 Dark = FMath::RoundToInt32(Marks.Black * SampleRate);
		TArray<double> Computed;
		Computed.Reserve(Frames);
		FTone Drone[4];
		FTone Glide;
		FTone Climb;
		FNoise Wind(0x5eed0001u);
		FNoise Air(0x5eed0002u);
		FNoise Rush(0x5eed0003u);
		FBand Windy;
		FBand Rushing;
		FSlope Airy[2];

		for (int32 Frame = 0; Frame < Dark; ++Frame)
		{
			const double At = static_cast<double>(Frame) / SampleRate;
			// How far the fall has come, how much room the voice is left, and how far the last rise has come.
			const double Risen = Way(At, Marks.Fall, Marks.Disc);
			const double Thin = Way(At, Marks.Greeting - 2.0 * Marks.Beat, Marks.Greeting) * (1.0 - Way(At, Marks.Spoken, Marks.Spoken + Marks.Beat));
			const double Last = FMath::Clamp((At - Marks.Spoken) / (Marks.Black - Marks.Spoken), 0.0, 1.0);

			// The drone: the heart's tone twice, a little apart so it breathes, its fifth and its octave. Driven, it
			// has overtones that small loudspeakers tell it by; under the voice it is driven less, and they go.
			const double Swing = 0.5 * Drone[0].Next(Tone) + 0.5 * Drone[1].Next(Tone + 0.17) + 0.35 * Drone[2].Next(1.5 * Tone + 0.11) + 0.2 * Drone[3].Next(2.0 * Tone + 0.29);
			const double Drive = FMath::Lerp(1.6, 0.6, Thin);
			const double Held = 0.22 - 0.1 * Thin;
			const double Level = FMath::Lerp(0.03 * Way(At, 0.0, 2.0 * Marks.Beat), Held, Risen) + 0.14 * Last;
			// Its pulse, on the beat, and twice a beat over the last bar.
			const double Beats = At / Marks.Beat * (At >= Marks.Black - 4.0 * Marks.Beat ? 2.0 : 1.0);
			const double Depth = 0.15 + 0.25 * Risen;
			const double Pulse = 1.0 - Depth + Depth * Throb(FMath::Frac(Beats));
			double Sample = Level * Pulse * FMath::Tanh(Drive * Swing) / FMath::Tanh(Drive * 1.2);

			// The fall toward the star: a tone that climbs an octave and a wind that climbs with it, gone before the
			// voice speaks.
			const double Falling = Risen * (1.0 - Way(At, Marks.Disc, Marks.Greeting - Marks.Beat));
			Sample += 0.05 * Falling * Glide.Next(2.0 * Tone * FMath::Pow(2.0, Risen));
			Sample += 0.05 * Falling * Risen * Windy.Next(Wind.Next(), 200.0 * FMath::Pow(6.0, Risen), 2.0);

			// The tension it holds: air far above the voice, which comes and goes slowly.
			const double Shimmer = 0.5 + 0.5 * FMath::Sin(UE_DOUBLE_TWO_PI * 0.23 * At);
			Sample += 0.012 * Way(At, Marks.Disc - 2.0 * Marks.Beat, Marks.Disc + 2.0 * Marks.Beat) * Shimmer * Airy[1].Above(Airy[0].Above(Air.Next(), 6000.0), 6000.0);

			// The last rise, once the longest announcement has ended: a rush that climbs through the voice's tones
			// and a tone that climbs two octaves.
			Sample += 0.22 * FMath::Square(Last) * Rushing.Next(Rush.Next(), VoiceLowest * FMath::Pow(20.0, Last), 3.0);
			Sample += 0.12 * FMath::Pow(Last, 1.5) * Climb.Next(2.0 * Tone * FMath::Pow(4.0, Last));

			Computed.Add(Sample * (1.0 - Way(At, Marks.Black - CutSeconds, Marks.Black)));
		}

		// The dark is silent, to the sample.
		Computed.AddZeroed(Frames - Dark);

		return AtPeak(Computed, BedPeak);
	}

	TArray<float> Hit(const OpeningSound::FMarks& Marks)
	{
		const double Seconds = FMath::Min(HitSeconds, Marks.Ring);
		const int32 Frames = FMath::RoundToInt32(Seconds * SampleRate);
		TArray<double> Computed;
		Computed.Reserve(Frames);
		FTone Boom;
		FTone Sub;
		FNoise Burst(0x5eed0004u);
		FSlope Crash;

		for (int32 Frame = 0; Frame < Frames; ++Frame)
		{
			const double At = static_cast<double>(Frame) / SampleRate;
			const double Come = 1.0 - FMath::Exp(-At / 0.002);
			const double Gone = Way(Seconds - At, 0.0, 0.3);
			// A skin far larger than the heart's, struck: its tone falls to the drone's octave below.
			const double Struck = FMath::Tanh(2.5 * FMath::Exp(-At / 0.45) * Boom.Next(0.8 * Tone + 90.0 * FMath::Exp(-At / 0.05)));
			const double Under = 0.5 * FMath::Exp(-At / 1.1) * Sub.Next(0.8 * Tone);
			// What it throws off: a burst that is bright at first and darkens as it dies away.
			const double Thrown = 0.6 * FMath::Exp(-At / 0.7) * Crash.Below(Burst.Next(), 500.0 + 9000.0 * FMath::Exp(-At / 0.5));
			Computed.Add(Come * Gone * (Struck + Under + Thrown));
		}

		return AtPeak(Computed, HitPeak);
	}
}
