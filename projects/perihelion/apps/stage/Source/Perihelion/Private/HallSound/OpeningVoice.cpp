#include "HallSound/OpeningVoice.h"

#include "Logging/StructuredLog.h"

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

	FOpeningVoice::FOpeningVoice(const TOptional<int32> Port) : Port(Port)
	{
	}

	double FOpeningVoice::MomentOf(const AnnouncementFetch::EPart Part)
	{
		const double Beat = Part == AnnouncementFetch::EPart::Greeting ? Opening::GreetingBeat : Opening::WelcomeBeat;

		return Beat * 60.0 / Score::Tempo;
	}

	void FOpeningVoice::Announce(const FStringView Id)
	{
		Drop();

		if (!Port)
		{
			UE_LOGFMT(LogPerihelionStage, Warning, "The opening plays without its announcement: no Launcher has told the stage where to ask for it.");

			return;
		}

		for (const AnnouncementFetch::EPart Part : {AnnouncementFetch::EPart::Greeting, AnnouncementFetch::EPart::Welcome})
		{
			const TSharedRef<TOptional<AnnouncementFetch::FOutcome>> Came = MakeShared<TOptional<AnnouncementFetch::FOutcome>>();
			AnnouncementFetch::FFetch Asked = AnnouncementFetch::Fetch(*Port, Id, Part, [Came](AnnouncementFetch::FOutcome&& Outcome) {
				Came->Emplace(MoveTemp(Outcome));
			});
			Open.Add({.Part = Part, .Asked = MoveTemp(Asked), .Came = Came});
		}
	}

	void FOpeningVoice::Drop()
	{
		Open.Reset();
	}

	TArray<FSoundCue> FOpeningVoice::Due(const double Reachable)
	{
		TArray<FSoundCue> Cues;

		for (int32 Index = Open.Num() - 1; Index >= 0; --Index)
		{
			const AnnouncementFetch::EPart Part = Open[Index].Part;
			TOptional<AnnouncementFetch::FOutcome>& Came = *Open[Index].Came;
			const bool bIsPast = MomentOf(Part) < Reachable;

			if (!Came && !bIsPast)
			{
				continue;
			}

			if (!Came || (bIsPast && !Came->HasError()))
			{
				LeaveOut(Part, TEXTVIEW("it was not there in time to be spoken from its start."));
			}
			else if (Came->HasError())
			{
				LeaveOut(Part, Came->GetError());
			}
			else
			{
				const TSharedRef<const FSoundClip> Clip = MakeShared<const FSoundClip>(Came->StealValue());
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
