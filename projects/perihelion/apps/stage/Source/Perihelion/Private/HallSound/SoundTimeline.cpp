#include "HallSound/SoundTimeline.h"

namespace Perihelion
{
	FSoundTimeline::FSoundTimeline(const int32 SampleRate) : SampleRate(SampleRate), FadeFrames(FMath::CeilToInt32(FadeSeconds * SampleRate))
	{
		Ending.SetNumZeroed(FadeFrames * Channels);
		Fading.SetNumZeroed(FadeFrames * Channels);
		EndingNext = Ending.Num();
	}

	void FSoundTimeline::Play(const TSharedRef<const FSoundCueSheet>& Sheet, const double Seconds)
	{
		checkf(Sheet->SampleRate() == SampleRate, TEXT("A sheet of %d Hz on a timeline of %d Hz."), Sheet->SampleRate(), SampleRate);
		Stop();
		Ended.Reset();
		const int64 First = FMath::RoundToInt64(Seconds * SampleRate);
		Playing.Emplace(FRun{.Sheet = Sheet, .First = First, .Next = First});
	}

	void FSoundTimeline::GoOn(const TSharedRef<const FSoundCueSheet>& Sheet)
	{
		checkf(Sheet->SampleRate() == SampleRate, TEXT("A sheet of %d Hz on a timeline of %d Hz."), Sheet->SampleRate(), SampleRate);

		if (!Ended)
		{
			return;
		}

		// The end that was faded out is not heard after all, and the one before it is as it was.
		Swap(Ending, Fading);
		EndingNext = Ended->EndingNext;
		Playing.Emplace(FRun{.Sheet = Sheet, .First = Ended->First, .Next = Ended->Next});
		Ended.Reset();
	}

	void FSoundTimeline::Stop()
	{
		Ended.Reset();

		if (!Playing)
		{
			return;
		}

		Ended.Emplace(FEnded{.First = Playing->First, .Next = Playing->Next, .EndingNext = EndingNext});

		// An end that is still heard goes on under the new one, so two jumps in a row do not click either.
		FMemory::Memzero(Fading.GetData(), Fading.NumBytes());
		Add(*Playing, Fading);

		for (int32 Sample = 0; Sample < Fading.Num(); ++Sample)
		{
			const int32 Frame = Sample / Channels;
			const float Left = 1.0f - static_cast<float>(Frame) / static_cast<float>(FadeFrames);
			const float Before = EndingNext + Sample < Ending.Num() ? Ending[EndingNext + Sample] : 0.0f;
			Fading[Sample] = Fading[Sample] * Left + Before;
		}

		Swap(Ending, Fading);
		EndingNext = 0;
		Playing.Reset();
	}

	void FSoundTimeline::Render(const TArrayView<float> Out)
	{
		FMemory::Memzero(Out.GetData(), Out.NumBytes());
		Ended.Reset();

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

		for (const FSoundCue& Cue : Run.Sheet->Cues())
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
				const float Left = Cue.bDoesFadeOut ? FMath::Min(static_cast<float>(CueFirst + Clip.Frames() - 1 - Frame) / static_cast<float>(FadeFrames), 1.0f) : 1.0f;
				const float Gain = Cue.Gain * Come * Left / FSoundClip::FullScale;
				Out[Target] += static_cast<float>(Clip.Samples[Source]) * Gain;
				Out[Target + 1] += static_cast<float>(Clip.Samples[Source + Clip.FrameSamples() - 1]) * Gain;
			}
		}
	}
}
