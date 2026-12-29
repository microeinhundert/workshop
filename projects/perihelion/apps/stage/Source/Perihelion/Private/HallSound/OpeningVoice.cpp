#include "HallSound/OpeningVoice.h"

#include "HAL/PlatformTime.h"
#include "Logging/StructuredLog.h"
#include "Misc/App.h"
#include "Tasks/Task.h"

#include "OpeningSound.h"

#include "Score.h"
#include "Score/Opening.h"
#include "Stage/StageLog.h"

namespace Perihelion
{
	namespace
	{
		/**
		 * What the log calls a part.
		 */
		const TCHAR* NameOf(const AnnouncementFetch::EPart Part)
		{
			switch (Part)
			{
				case AnnouncementFetch::EPart::Greeting:
					return TEXT("greeting");
				case AnnouncementFetch::EPart::Welcome:
					return TEXT("welcome");
			}

			checkNoEntry();
			return TEXT("");
		}
	}

	FOpeningVoice::FOpeningVoice(const TOptional<int32> Port, FWorker Worker) : Port(Port), Worker(MoveTemp(Worker))
	{
	}

	namespace
	{
		/**
		 * How many parts are awaited, of every voice there is.
		 */
		std::atomic<int32> AwaitedParts = 0;
	}

	FOpeningVoice::FReady::FReady()
	{
		++AwaitedParts;
	}

	FOpeningVoice::FReady::~FReady()
	{
		if (!bIsThere)
		{
			--AwaitedParts;
		}
	}

	void FOpeningVoice::FReady::Come(TValueOrError<TSharedRef<const FSoundClip>, FString>&& Result)
	{
		Outcome.Emplace(MoveTemp(Result));
		CameAt = FPlatformTime::Seconds();
		bIsThere = true;
		--AwaitedParts;
	}

	int32 FOpeningVoice::Awaited()
	{
		return AwaitedParts;
	}

	FOpeningVoice::FWorker FOpeningVoice::OnTasks()
	{
		return [](TUniqueFunction<void()>&& Work) {
			UE::Tasks::Launch(UE_SOURCE_LOCATION, MoveTemp(Work));
		};
	}

	double FOpeningVoice::MomentOf(const AnnouncementFetch::EPart Part)
	{
		const double Beat = Part == AnnouncementFetch::EPart::Greeting ? Opening::GreetingBeat : Opening::WelcomeBeat;

		return Beat * 60.0 / Score::Tempo;
	}

	double FOpeningVoice::LongestOf(const AnnouncementFetch::EPart Part)
	{
		return Part == AnnouncementFetch::EPart::Greeting ? MomentOf(AnnouncementFetch::EPart::Welcome) - MomentOf(AnnouncementFetch::EPart::Greeting) : OpeningSound::LongestWelcomeSeconds + OpeningSound::WelcomeToleranceSeconds;
	}

	void FOpeningVoice::Announce(const FStringView Id, const int32 SampleRate)
	{
		Drop();

		if (!Port)
		{
			UE_LOGFMT(LogPerihelionStage, Warning, "The opening plays without its announcement: no Launcher has told the stage where to ask for it.");

			return;
		}

		Watch = FWatch{.AskedAt = FPlatformTime::Seconds()};

		for (const AnnouncementFetch::EPart Part : {AnnouncementFetch::EPart::Greeting, AnnouncementFetch::EPart::Welcome})
		{
			const TSharedRef<FReady> Ready = MakeShared<FReady>();
			AnnouncementFetch::FFetch Asked = AnnouncementFetch::Fetch(*Port, Id, Part, [Ready, Part, SampleRate, Making = Worker](AnnouncementFetch::FOutcome&& Outcome) {
				Take(Ready, Part, MoveTemp(Outcome), SampleRate, Making);
			});
			Open.Add({.Part = Part, .Asked = MoveTemp(Asked), .Ready = Ready});
		}
	}

	void FOpeningVoice::Take(const TSharedRef<FReady>& Ready, const AnnouncementFetch::EPart Part, AnnouncementFetch::FOutcome&& Outcome, const int32 SampleRate, const FWorker& Worker)
	{
		if (Outcome.HasValue() && Outcome.GetValue().Seconds() <= LongestOf(Part))
		{
			// Off the game thread: the best resampler takes long enough for a picture to stand still.
			Worker([Ready, Clip = MakeShared<const FSoundClip>(Outcome.StealValue()), SampleRate]() {
				Ready->Come(MakeValue(SoundClips::AtRate(Clip, SampleRate)));
			});

			return;
		}

		// To the hundredth of a millisecond, so a part that is one frame too long is seen to be.
		Ready->Come(MakeError(Outcome.HasError() ? Outcome.StealError() : FString::Printf(TEXT("it lasts %.2f ms, and the opening has room for %.2f ms."), 1000.0 * Outcome.GetValue().Seconds(), 1000.0 * LongestOf(Part))));
	}

	void FOpeningVoice::Drop()
	{
		Open.Reset();
		Watch.Reset();
	}

	void FOpeningVoice::See()
	{
		// The frames a part needs to show what its laying cost: the one it is laid in ends in the next.
		constexpr int32 FramesAfter = 3;

		if (!Watch)
		{
			return;
		}

		++Watch->Frames;
		Watch->Longest = FMath::Max(Watch->Longest, FApp::GetDeltaTime());

		if (Open.IsEmpty() && ++Watch->After > FramesAfter)
		{
			const double Millis = Watch->Longest * 1000.0;
			UE_LOGFMT(LogPerihelionStage, Display, "Of the {Frames} frames from the announcement being asked for to {After} frames after its last part, the longest took {Longest} ms.", Watch->Frames, FramesAfter, Millis);
			Watch.Reset();
		}
	}

	TArray<FSoundCue> FOpeningVoice::Due(const double Reachable, const int32 SampleRate)
	{
		TArray<FSoundCue> Cues;

		See();

		for (int32 Index = Open.Num() - 1; Index >= 0; --Index)
		{
			const AnnouncementFetch::EPart Part = Open[Index].Part;
			const FReady& Ready = *Open[Index].Ready;
			const bool bIsThere = Ready.bIsThere;
			const bool bIsPast = MomentOf(Part) < Reachable;

			if (!bIsThere && !bIsPast)
			{
				continue;
			}

			if (bIsThere && Ready.Outcome->HasError())
			{
				LeaveOut(Part, Ready.Outcome->GetError());
			}
			else if (!bIsThere || bIsPast)
			{
				LeaveOut(Part, TEXTVIEW("it was not there in time to be spoken from its start."));
			}
			else if (const TSharedRef<const FSoundClip> Clip = Ready.Outcome->GetValue(); Clip->SampleRate != SampleRate)
			{
				LeaveOut(Part, TEXTVIEW("it was made ready for another output than the one that plays now."));
			}
			else
			{
				const double Length = Clip->Seconds();
				const double Waited = Watch ? (Ready.CameAt - Watch->AskedAt) * 1000.0 : 0.0;
				UE_LOGFMT(LogPerihelionStage, Display, "The {Part} of the announcement is laid over the opening: {Length} s of sound, ready {Waited} ms after it was asked for.", NameOf(Part), Length, Waited);
				Cues.Add({.Clip = Clip, .Seconds = MomentOf(Part), .Gain = Gain});
			}

			// Its fetch ends with it, so nothing of it comes after.
			Open.RemoveAt(Index);
		}

		return Cues;
	}

	void FOpeningVoice::LeaveOut(const AnnouncementFetch::EPart Part, const FStringView Reason)
	{
		UE_LOGFMT(LogPerihelionStage, Warning, "The opening plays without the {Part} of its announcement: {Reason}", NameOf(Part), Reason);
	}
}
