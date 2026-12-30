#include "HallSound/SynthParts.h"

namespace Perihelion::SynthParts
{
	namespace
	{
		/**
		 * How long the cut into the dark takes, seconds: short of a click, and gone within the picture's frame.
		 */
		constexpr double CutSeconds = 0.008;
	}

	double Way(const double At, const double From, const double To)
	{
		return FMath::SmoothStep(From, To, At);
	}

	FNoise::FNoise(const uint32 Seed) : State(Seed)
	{
	}

	double FNoise::Next()
	{
		State = State * 1664525u + 1013904223u;

		return static_cast<double>(State >> 8) / 8388608.0 - 1.0;
	}

	double FSlope::Below(const double Sample, const double Edge)
	{
		Kept += (1.0 - FMath::Exp(-UE_DOUBLE_TWO_PI * Edge / SampleRate)) * (Sample - Kept);

		return Kept;
	}

	double FSlope::Above(const double Sample, const double Edge)
	{
		return Sample - Below(Sample, Edge);
	}

	double FTone::Next(const double Pitch)
	{
		Turns = FMath::Frac(Turns + Pitch / SampleRate);

		return FMath::Sin(UE_DOUBLE_TWO_PI * Turns);
	}

	double FTone::NextSquare(const double Pitch)
	{
		Turns = FMath::Frac(Turns + Pitch / SampleRate);

		return Turns < 0.5 ? 1.0 : -1.0;
	}

	FChord::FChord(const TConstArrayView<FVoice> Voices, const int32 Channel)
	{
		for (int32 Place = 0; Place < Voices.Num(); ++Place)
		{
			const FVoice& Voice = Voices[Place];
			Sung.Add({.Voice = {.Pitch = Voice.Pitch * (Channel == 0 ? 0.997 : 1.004), .Share = Voice.Share}, .Turns = FMath::Frac(0.37 * Place + 0.1 + 0.21 * Channel)});
		}
	}

	double FChord::Next(const double Bent)
	{
		double Sum = 0.0;

		for (FSung& Each : Sung)
		{
			Each.Turns = FMath::Frac(Each.Turns + Bent * Each.Voice.Pitch / SampleRate);
			Sum += Each.Voice.Share * (2.0 * Each.Turns - 1.0);
		}

		return Sum;
	}

	FTrack::FTrack(const double Seconds, const double InDark) : Dark(FMath::RoundToInt32(InDark * SampleRate))
	{
		Samples.SetNumZeroed(FMath::RoundToInt32(Seconds * SampleRate) * Channels);
	}

	void FTrack::Lay(const double From, const double Seconds, const TFunctionRef<double(double At)>& Sample, const TFunctionRef<double(double At)>& Side)
	{
		const int32 First = FMath::RoundToInt32(From * SampleRate);
		const int32 Frames = FMath::Min(FMath::CeilToInt32(Seconds * SampleRate), Dark - First);

		for (int32 Frame = 0; Frame < Frames; ++Frame)
		{
			const double At = static_cast<double>(Frame) / SampleRate;
			const double Value = UE_DOUBLE_SQRT_2 * Sample(At);
			const double Place = Side(At);
			Samples[(First + Frame) * Channels] += FMath::Sqrt(1.0 - Place) * Value;
			Samples[(First + Frame) * Channels + 1] += FMath::Sqrt(Place) * Value;
		}
	}

	void FTrack::Lay(const double From, const double Seconds, const TFunctionRef<double(double At)>& Sample, const double Side)
	{
		Lay(From, Seconds, Sample, [Side](double) {
			return Side;
		});
	}

	void FTrack::LayOn(const int32 Channel, const double From, const double Seconds, const TFunctionRef<double(double At)>& Sample)
	{
		const int32 First = FMath::RoundToInt32(From * SampleRate);
		const int32 Frames = FMath::Min(FMath::CeilToInt32(Seconds * SampleRate), Dark - First);

		for (int32 Frame = 0; Frame < Frames; ++Frame)
		{
			Samples[(First + Frame) * Channels + Channel] += Sample(static_cast<double>(Frame) / SampleRate);
		}
	}

	TArrayView<double> FTrack::Laid()
	{
		return Samples;
	}

	TArray<float> FTrack::Cut()
	{
		for (int32 Frame = Dark - FMath::RoundToInt32(CutSeconds * SampleRate); Frame < Dark; ++Frame)
		{
			const double Left = Way(static_cast<double>(Dark - Frame) / SampleRate, 0.0, CutSeconds);
			Samples[Frame * Channels] *= Left;
			Samples[Frame * Channels + 1] *= Left;
		}

		TArray<float> Sound;
		Sound.Reserve(Samples.Num());

		for (const double Sample : Samples)
		{
			Sound.Add(static_cast<float>(Sample));
		}

		return Sound;
	}
}
