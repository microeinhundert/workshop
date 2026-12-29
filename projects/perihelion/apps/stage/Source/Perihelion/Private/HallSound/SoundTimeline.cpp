#include "HallSound/SoundTimeline.h"

namespace Perihelion
{
	FSoundTimeline::FSoundTimeline(const int32 SampleRate) : SampleRate(SampleRate), FadeFrames(FMath::CeilToInt32(FadeSeconds * SampleRate))
	{
	}

	void FSoundTimeline::Play(TArray<FSoundCue> Cues, const double Seconds)
	{
		for (const FSoundCue& Cue : Cues)
		{
			checkf(Cue.Clip->SampleRate == SampleRate, TEXT("A clip of %d Hz on a timeline of %d Hz."), Cue.Clip->SampleRate, SampleRate);
		}

		Stop();
		const int64 First = FMath::RoundToInt64(Seconds * SampleRate);
		Playing = FRun{.Cues = MoveTemp(Cues), .First = First, .Next = First};
	}

	void FSoundTimeline::Stop()
	{
		if (!Playing)
		{
			return;
		}

		// An end that is still heard goes on under the new one, so two jumps in a row do not click either.
		TArray<float> Rest;
		Rest.SetNumZeroed(FMath::Max(FadeFrames * Channels, Ending.Num() - EndingNext));
		Add(*Playing, MakeArrayView(Rest).Left(FadeFrames * Channels));

		for (int32 Sample = 0; Sample < Rest.Num(); ++Sample)
		{
			const int32 Frame = Sample / Channels;
			const float Left = FMath::Max(1.0f - static_cast<float>(Frame) / static_cast<float>(FadeFrames), 0.0f);
			const float Before = EndingNext + Sample < Ending.Num() ? Ending[EndingNext + Sample] : 0.0f;
			Rest[Sample] = Rest[Sample] * Left + Before;
		}

		Ending = MoveTemp(Rest);
		EndingNext = 0;
		Playing.Reset();
	}

	void FSoundTimeline::Render(const TArrayView<float> Out)
	{
		FMemory::Memzero(Out.GetData(), Out.NumBytes());

		if (Playing)
		{
			Add(*Playing, Out);
			Playing->Next += Out.Num() / Channels;
		}

		const int32 Heard = FMath::Min(Out.Num(), Ending.Num() - EndingNext);

		for (int32 Sample = 0; Sample < Heard; ++Sample)
		{
			Out[Sample] += Ending[EndingNext + Sample];
		}

		EndingNext += Heard;
	}

	TOptional<double> FSoundTimeline::Moment() const
	{
		return Playing ? static_cast<double>(Playing->Next) / SampleRate : TOptional<double>();
	}

	void FSoundTimeline::Add(const FRun& Run, const TArrayView<float> Out) const
	{
		const int64 End = Run.Next + Out.Num() / Channels;

		for (const FSoundCue& Cue : Run.Cues)
		{
			const FSoundClip& Clip = *Cue.Clip;
			const int64 CueFirst = FMath::RoundToInt64(Cue.Seconds * SampleRate);
			const int64 From = FMath::Max(Run.Next, CueFirst);
			const int64 To = FMath::Min(End, CueFirst + Clip.Frames());
			// Only what sounds already where the run starts is cut into, so only that fades in.
			const bool bIsCutInto = CueFirst < Run.First;

			for (int64 Frame = From; Frame < To; ++Frame)
			{
				const float Come = bIsCutInto ? FMath::Min(static_cast<float>(Frame - Run.First) / static_cast<float>(FadeFrames), 1.0f) : 1.0f;
				const int32 Source = static_cast<int32>(Frame - CueFirst) * Clip.FrameSamples();
				const int32 Target = static_cast<int32>(Frame - Run.Next) * Channels;
				const float Gain = Cue.Gain * Come;
				Out[Target] += Clip.Samples[Source] * Gain;
				Out[Target + 1] += Clip.Samples[Source + Clip.FrameSamples() - 1] * Gain;
			}
		}
	}
}
