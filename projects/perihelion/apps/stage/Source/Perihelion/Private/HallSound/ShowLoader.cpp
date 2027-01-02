#include "HallSound/ShowLoader.h"

#include "HAL/PlatformProcess.h"
#include "HttpManager.h"
#include "HttpModule.h"
#include "Logging/StructuredLog.h"

#include "Score/ShowLimits.h"
#include "Stage/ShowMoment.h"
#include "Stage/StageLog.h"

namespace Perihelion
{
	FShowLoader::FShowLoader(const TOptional<int32> Port, FSoundWorker Worker) : Port(Port), Worker(MoveTemp(Worker)), Present(MakeUnique<FTrackLoader>(Port, this->Worker)), Coming(MakeUnique<FTrackLoader>(Port, this->Worker))
	{
	}

	FPerihelionTrackLoad FShowLoader::LoadOf(const FPerihelionShowTrack& Track)
	{
		return {.Track = Track.Track, .Music = Track.Music, .Score = Track.Score};
	}

	void FShowLoader::Arrange(TArray<FEntry>& List)
	{
		double Start = 0.0;

		for (int32 Each = 0; Each < List.Num(); ++Each)
		{
			FEntry& Entry = List[Each];
			Entry.StartSeconds = Start;
			// The first begins with its score's first beat, which may lie a little before its sound.
			Entry.LengthSeconds = Entry.Measure.SoundSeconds + (Each == 0 ? Entry.Measure.StartsAt : 0.0);
			Start += Entry.LengthSeconds + Entry.Asked.PauseSeconds.Get(0.0);
		}
	}

	double FShowLoader::LengthOf(const TArray<FEntry>& List)
	{
		return List.IsEmpty() ? 0.0 : List.Last().StartSeconds + List.Last().LengthSeconds;
	}

	void FShowLoader::Load(const FPerihelionShowLoad& Command, const TOptional<int32> InSampleRate)
	{
		SampleRate = InSampleRate;
		Failure.Empty();
		Check.Emplace(FCheck{.Tracks = Command.Tracks, .Measurer = MakeUnique<FShowMeasurer>(Port, Worker, Command.Tracks)});
	}

	void FShowLoader::Load(const FPerihelionTrackLoad& Command, const TOptional<int32> InSampleRate)
	{
		SampleRate = InSampleRate;
		Failure.Empty();
		Check.Reset();
		TArray<FEntry> List;
		List.Add({.Asked = {.Track = Command.Track, .Music = Command.Music, .Score = Command.Score}});
		Adopt(MoveTemp(List), false);
	}

	bool FShowLoader::Unload()
	{
		Check.Reset();
		Replacement.Reset();
		Jumping.Reset();
		Failure.Empty();
		Prepare(INDEX_NONE);
		PresentTrack.Reset();
		Entries.Empty();
		Place = INDEX_NONE;
		bDoesFollow = false;

		return Present->Unload();
	}

	bool FShowLoader::Jump(const FPerihelionTransport& Command, const bool bWaitsForWarning)
	{
		// The show is to be where this command sends it, and no longer where a start before it did.
		if (Command.TrackIndex || Command.Seconds)
		{
			LeaveStart();
		}

		if (Command.TrackIndex && *Command.TrackIndex != Place)
		{
			if (Entries.IsValidIndex(*Command.TrackIndex))
			{
				Entries[*Command.TrackIndex].Failure.Empty();
				Jumping = FTrackJump{.Place = *Command.TrackIndex, .Transport = Command, .bWaitsForWarning = bWaitsForWarning};
			}

			return true;
		}

		if (Command.TrackIndex || Command.Seconds)
		{
			Jumping.Reset();
		}
		else if (Jumping)
		{
			Jumping->Transport.bIsPlaying = Command.bIsPlaying;
			Jumping->Transport.Rate = Command.Rate ? Command.Rate : Jumping->Transport.Rate;
			Jumping->bWaitsForWarning = false;
		}

		return false;
	}

	void FShowLoader::LeaveStart()
	{
		if (Check)
		{
			Check->bStartsOver = false;
		}

		if (Replacement && Replacement->bStartsOver)
		{
			Replacement->bStartsOver = false;
			Replacement->bIsLeft = true;
		}
	}

	void FShowLoader::WaitForWarning()
	{
		if (Jumping && Jumping->Transport.bIsPlaying)
		{
			Jumping->bWaitsForWarning = true;
		}
	}

	bool FShowLoader::NextActAfterStart()
	{
		if (!Jumping || !Jumping->Start)
		{
			return false;
		}

		++Jumping->NextActs;

		return true;
	}

	TOptional<FTrackJump> FShowLoader::DropJump()
	{
		TOptional<FTrackJump> Dropped = MoveTemp(Jumping);
		Jumping.Reset();

		// The show goes on from where it is by then, so a new list comes in as into any show that plays.
		LeaveStart();

		return Dropped;
	}

	bool FShowLoader::IsJumping() const
	{
		return Jumping.IsSet();
	}

	bool FShowLoader::StartOver(const FPerihelionShowStart& Start, const FPerihelionTransport& Transport)
	{
		if (Check)
		{
			Check->bStartsOver = true;
		}

		if (Replacement)
		{
			Replacement->bStartsOver = true;
			Replacement->bIsLeft = false;
		}

		// What failed in the show before is tried again in this one.
		for (FEntry& Entry : Entries)
		{
			Entry.Failure.Empty();
		}

		Jumping.Reset();

		// The first track may play as one that follows, where a new list has put it first: then it begins anew too.
		if (Place > 0 || bDoesFollow)
		{
			Jumping = FTrackJump{.Transport = Transport, .Start = Start};
		}

		return Jumping.IsSet();
	}

	void FShowLoader::Turn()
	{
		Swap(Present, Coming);
		PresentTrack = MoveTemp(ComingTrack);
		Place = ComingPlace;
		bDoesFollow = true;
		Prepare(INDEX_NONE);
	}

	void FShowLoader::TakeCheck()
	{
		TOptional<FShowMeasurer::FOutcome> Outcome = Check ? Check->Measurer->Take() : TOptional<FShowMeasurer::FOutcome>();

		if (!Outcome)
		{
			return;
		}

		const FCheck Done = MoveTemp(*Check);
		Check.Reset();
		// Not the member yet, which may hold what was wrong with the list before.
		FString Refusal;
		TArray<FEntry> List;

		if (Outcome->HasValue())
		{
			for (int32 Each = 0; Each < Done.Tracks.Num(); ++Each)
			{
				List.Add({.Asked = Done.Tracks[Each], .Measure = Outcome->GetValue()[Each]});
			}

			Arrange(List);
		}
		else
		{
			Refusal = Outcome->StealError();
		}

		if (const double Seconds = LengthOf(List); Seconds > ShowLimits::LongestShowSeconds)
		{
			Refusal = FString::Printf(TEXT("The Show is %.1f s long with its pauses, and may be %.0f s at most."), Seconds, ShowLimits::LongestShowSeconds);
		}

		Failure = MoveTemp(Refusal);

		if (!Failure.IsEmpty())
		{
			UE_LOGFMT(LogPerihelionStage, Warning, "The list of Tracks is not taken: {Reason}", Failure);
			return;
		}

		Adopt(MoveTemp(List), Done.bStartsOver || (Jumping && Jumping->Start));
	}

	int32 FShowLoader::NearestOf(const TConstArrayView<FEntry> List, const FString& Track, const int32 InPlace)
	{
		int32 Found = INDEX_NONE;

		for (int32 Each = 0; Each < List.Num(); ++Each)
		{
			if (List[Each].Asked.Track == Track && (Found == INDEX_NONE || FMath::Abs(Each - InPlace) < FMath::Abs(Found - InPlace)))
			{
				Found = Each;
			}
		}

		return Found;
	}

	void FShowLoader::Adopt(TArray<FEntry>&& List, const bool bStartsOver)
	{
		const int32 Found = PresentTrack ? NearestOf(MakeArrayView(List).Left(bStartsOver ? 1 : List.Num()), TrackState().Loaded, Place) : INDEX_NONE;

		if (Found != INDEX_NONE)
		{
			TakeInPlace(MoveTemp(List), Found);
			return;
		}

		// The one that comes is let go first: no third track is ever held beside the two.
		Prepare(INDEX_NONE);
		Replacement = FReplacement{.Entries = MoveTemp(List), .bStartsOver = bStartsOver};
		AwaitFirst(0);
	}

	bool FShowLoader::TakeJumpAlong(const TArray<FEntry>& List)
	{
		// A new start is the first track's in any list.
		if (!Jumping || Jumping->Start)
		{
			if (Jumping)
			{
				Jumping->Place = 0;
			}

			return true;
		}

		Jumping->Place = NearestOf(List, Entries[Jumping->Place].Asked.Track, Jumping->Place);

		return Jumping->Place != INDEX_NONE;
	}

	void FShowLoader::TakeInPlace(TArray<FEntry>&& List, const int32 InPlace)
	{
		// The track is not to leave its moment for one of a track that is gone.
		if (!TakeJumpAlong(List))
		{
			Jumping->Place = InPlace;
			Jumping->Transport.Seconds.Reset();
			Jumping->bStays = true;
		}

		Replacement.Reset();
		List[InPlace].Measure = {.SoundSeconds = PresentTrack->SoundSeconds, .StartsAt = PresentTrack->Sound.StartsAt};
		Arrange(List);
		Entries = MoveTemp(List);
		Place = InPlace;
		// What was made ready for the list before is the next of this one only where it is the same.
		const int32 After = NextPlace();
		ComingPlace = After != INDEX_NONE && IsComing(Entries[After].Asked) ? After : INDEX_NONE;
		Present->Load(LoadOf(Entries[Place].Asked), SampleRate);
	}

	void FShowLoader::AwaitFirst(const int32 InPlace)
	{
		if (!Replacement->Entries.IsValidIndex(InPlace))
		{
			// Of one track alone its own state says why.
			Failure = Replacement->Entries.Num() > 1 ? TEXT("None of its Tracks can be played. The first: ") + Replacement->Entries[0].Failure : FString();
			Replacement.Reset();
			return;
		}

		const FPerihelionShowTrack& Asked = Replacement->Entries[InPlace].Asked;
		Replacement->Place = InPlace;

		if (PresentTrack && TrackState().Loaded == Asked.Track)
		{
			TakeInPlace(TArray<FEntry>(MoveTemp(Replacement->Entries)), InPlace);
			return;
		}

		Present->Load(LoadOf(Asked), SampleRate);
	}

	TOptional<FTrackLanding> FShowLoader::TakePresent()
	{
		if (TOptional<FTrack> Track = Present->Take())
		{
			FTrackLanding Landing{.Track = *Track, .bIsOfNewList = Replacement.IsSet()};

			if (Replacement)
			{
				// Its moment was one of a track that is gone, but whether and how fast the show plays holds for any.
				if (!TakeJumpAlong(Replacement->Entries))
				{
					Jumping->Place = Replacement->Place;
					Jumping->Transport.Seconds.Reset();
				}

				if (Jumping)
				{
					Jumping->bStays = false;
				}

				Entries = MoveTemp(Replacement->Entries);
				Place = Replacement->Place;
				bDoesFollow = false;
				Replacement.Reset();

				// One to another track of the list goes on once that is there.
				if (Jumping && (Jumping->Start || Jumping->Place == Place))
				{
					Landing.Jump = MoveTemp(*Jumping);
					Jumping.Reset();
				}
			}

			PresentTrack = MoveTemp(Track);
			Entries[Place].Measure = {.SoundSeconds = PresentTrack->SoundSeconds, .StartsAt = PresentTrack->Sound.StartsAt};
			Arrange(Entries);
			Landing.bDoesFollow = bDoesFollow;
			Landing.StartsAt = PresentStartsAt();

			return Landing;
		}

		if (Replacement && TrackState().Fetching.IsEmpty())
		{
			Replacement->Entries[Replacement->Place].Failure = TrackState().Failure;
			AwaitFirst(Replacement->Place + 1);
		}

		return {};
	}

	TOptional<FTrackLanding> FShowLoader::TakeJump(const bool bIsOver, const bool bIsPause)
	{
		if (!Jumping || Replacement)
		{
			return {};
		}

		// The next act is to be one of the list the show starts with, and not of whichever is there first.
		if (Check && Jumping->NextActs > 0)
		{
			return {};
		}

		if (Jumping->Place != Place)
		{
			Prepare(Jumping->Place);

			if (!Entries[Jumping->Place].Failure.IsEmpty())
			{
				// A show starts with the first of its tracks that can be had; a jump to one that cannot goes nowhere.
				if (Jumping->Start)
				{
					++Jumping->Place;
				}
				else
				{
					Jumping.Reset();
				}

				return {};
			}

			if (!ComingTrack)
			{
				return {};
			}

			Turn();
		}

		FTrackJump Jump = MoveTemp(*Jumping);
		Jumping.Reset();
		// At the end, and in a pause that nothing follows, there is no moment to stay at.
		Jump.bStays = Jump.bStays && !bIsOver && (!bIsPause || NextPlace() != INDEX_NONE);
		bDoesFollow = Jump.bStays ? bDoesFollow : Place > 0 && !Jump.Start;

		return FTrackLanding{.Track = *PresentTrack, .bDoesFollow = bDoesFollow, .Jump = MoveTemp(Jump), .StartsAt = PresentStartsAt()};
	}

	bool FShowLoader::IsComing(const FPerihelionShowTrack& Asked) const
	{
		return ComingAsked && ComingAsked->Track == Asked.Track && ComingAsked->Score == Asked.Score && (!Asked.Score || ComingAsked->Music == Asked.Music);
	}

	void FShowLoader::Prepare(const int32 InPlace)
	{
		ComingPlace = InPlace;

		if (InPlace == INDEX_NONE)
		{
			Coming->Unload();
			ComingTrack.Reset();
			ComingAsked.Reset();
			return;
		}

		const FPerihelionShowTrack& Asked = Entries[InPlace].Asked;
		const bool bIsSameTrack = ComingAsked && ComingAsked->Track == Asked.Track;
		const bool bIsSame = IsComing(Asked);

		if (!bIsSame)
		{
			if (!bIsSameTrack)
			{
				Coming->Unload();
			}

			ComingTrack.Reset();
		}

		// Another music alone leaves the track as it is, and is only to be named.
		if (!bIsSame || ComingAsked->Music != Asked.Music)
		{
			Coming->Load(LoadOf(Asked), SampleRate);
		}

		ComingAsked = Asked;

		if (TOptional<FTrack> Track = Coming->Take())
		{
			ComingTrack = MoveTemp(Track);
			Entries[InPlace].Measure = {.SoundSeconds = ComingTrack->SoundSeconds, .StartsAt = ComingTrack->Sound.StartsAt};
			Arrange(Entries);
		}
		else if (!ComingTrack && Coming->State().Fetching.IsEmpty())
		{
			Entries[InPlace].Failure = Coming->State().Failure;
			ComingAsked.Reset();
		}
	}

	int32 FShowLoader::NextPlace() const
	{
		for (int32 Each = Place + 1; Place != INDEX_NONE && Each < Entries.Num(); ++Each)
		{
			if (Entries[Each].Failure.IsEmpty())
			{
				return Each;
			}
		}

		return INDEX_NONE;
	}

	TOptional<FTrackLanding> FShowLoader::Take(const bool bIsOver, const bool bIsPause)
	{
		TakeCheck();

		if (Replacement && Replacement->bIsLeft)
		{
			Replacement->bIsLeft = false;

			// Where the list lacks the one that plays, its first is still to come, and goes on coming.
			if (const int32 Found = NearestOf(Replacement->Entries, TrackState().Loaded, Place); PresentTrack && Found != INDEX_NONE)
			{
				TakeInPlace(TArray<FEntry>(MoveTemp(Replacement->Entries)), Found);
			}
		}

		if (TOptional<FTrackLanding> Landing = TakePresent())
		{
			return Landing;
		}

		if (TOptional<FTrackLanding> Landing = TakeJump(bIsOver, bIsPause))
		{
			return Landing;
		}

		if (!Jumping && !Replacement)
		{
			// A show that is over starts again with its first track, which is there by then.
			const bool bIsFirstNext = bIsOver && Place > 0 && Entries[0].Failure.IsEmpty();
			Prepare(bIsFirstNext ? 0 : NextPlace());
		}

		return {};
	}

	TOptional<FTrackLanding> FShowLoader::Wait()
	{
		constexpr float Turn = 0.005f;
		TOptional<FTrackLanding> Landing = Take(false);

		while (!Landing && (Check || Replacement))
		{
			// The engine hands an answer over as its manager takes its turn, which it does between two frames.
			FHttpModule::Get().GetHttpManager().Tick(Turn);
			FPlatformProcess::Sleep(Turn);
			Landing = Take(false);
		}

		return Landing;
	}

	TOptional<FNextTrack> FShowLoader::Next() const
	{
		const int32 After = NextPlace();

		if (After == INDEX_NONE)
		{
			return {};
		}

		const bool bIsReady = ComingPlace == After && !Jumping && !Replacement;

		return FNextTrack{.PauseSeconds = Entries[Place].Asked.PauseSeconds.Get(0.0), .Track = bIsReady ? ComingTrack : TOptional<FTrack>()};
	}

	TOptional<int32> FShowLoader::PlaceAfter() const
	{
		const int32 After = NextPlace();

		if (After != INDEX_NONE)
		{
			return After;
		}

		return Place > 0 ? 0 : TOptional<int32>();
	}

	double FShowLoader::StartsAt(const int32 InPlace) const
	{
		return Entries[InPlace].Measure.StartsAt;
	}

	int32 FShowLoader::Num() const
	{
		return Entries.Num();
	}

	double FShowLoader::ShowSeconds(const FShowMoment& Moment) const
	{
		const FEntry& Entry = Entries[Place];
		const double End = Entry.StartSeconds + Entry.LengthSeconds;

		if (Moment.IsDark())
		{
			return Moment.IsPause() ? End + FMath::Clamp(Moment.OverSeconds, 0.0, Entry.Asked.PauseSeconds.Get(0.0)) : End;
		}

		return FMath::Clamp(Entry.StartSeconds + Moment.Seconds - PresentEntersAt(), Entry.StartSeconds, End);
	}

	double FShowLoader::PresentEntersAt() const
	{
		return Place > 0 ? Entries[Place].Measure.StartsAt : 0.0;
	}

	double FShowLoader::PresentStartsAt() const
	{
		double PassedOver = 0.0;

		for (const FEntry& Entry : MakeArrayView(Entries).Left(Place))
		{
			PassedOver += Entry.Failure.IsEmpty() ? 0.0 : Entry.LengthSeconds + Entry.Asked.PauseSeconds.Get(0.0);
		}

		return Entries[Place].StartSeconds - PassedOver - PresentEntersAt();
	}

	double FShowLoader::ShowLengthSeconds() const
	{
		return LengthOf(Entries);
	}

	FPerihelionShowState FShowLoader::State() const
	{
		const int32 After = NextPlace();
		FPerihelionShowState Said{
			.TrackIndex = Place == INDEX_NONE ? TOptional<int32>() : Place,
			.NextIndex = After == INDEX_NONE ? TOptional<int32>() : After,
			.bIsNextReady = After != INDEX_NONE && ComingPlace == After && ComingTrack.IsSet(),
			.JumpingToIndex = Jumping ? Jumping->Place : TOptional<int32>(),
			.bIsLoading = Check.IsSet() || Replacement.IsSet(),
			.Failure = Failure,
		};

		for (const FEntry& Entry : Entries)
		{
			Said.Tracks.Add({
				.Track = Entry.Asked.Track,
				.Music = Entry.Asked.Music.Get(FString()),
				.Score = Entry.Asked.Score.Get(FString()),
				.StartSeconds = Entry.StartSeconds,
				.LengthSeconds = Entry.LengthSeconds,
				.PauseSeconds = Entry.Asked.PauseSeconds.Get(0.0),
				.Failure = Entry.Failure,
			});
		}

		// Another score may be on its way, or have failed: what plays is the one that is loaded.
		if (Said.Tracks.IsValidIndex(Place))
		{
			Said.Tracks[Place].Music = TrackState().Music;
			Said.Tracks[Place].Score = TrackState().Score;
		}

		return Said;
	}

	const FPerihelionTrackState& FShowLoader::TrackState() const
	{
		return Present->State();
	}

	TSharedPtr<const FLoadedScore> FShowLoader::Score() const
	{
		return PresentTrack ? PresentTrack->Score : nullptr;
	}

	bool FShowLoader::IsScoreComing() const
	{
		const bool bIsListed = Check && Check->Tracks.ContainsByPredicate([](const FPerihelionShowTrack& Asked) {
			return Asked.Score.IsSet();
		});

		return bIsListed || !TrackState().FetchingScore.IsEmpty();
	}
}
