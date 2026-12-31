#include "HallSound/TrackLoader.h"

#include <atomic>

#include "HAL/PlatformProcess.h"
#include "HttpManager.h"
#include "HttpModule.h"
#include "Logging/StructuredLog.h"
#include "Tasks/Task.h"

#include "Stage/StageLog.h"

namespace Perihelion
{
	/**
	 * A sound that is being made ready, shared by who waits for it and who makes it.
	 */
	struct FTrackLoader::FWork
	{
		/**
		 * The sound, or why there is none. Written once, by the game thread or by the
		 * task, before `bIsThere` is set; read by the game thread alone, after it.
		 */
		TOptional<TValueOrError<FSound, FString>> Outcome;

		/**
		 * Whether the outcome is written.
		 */
		std::atomic<bool> bIsThere = false;

		/**
		 * Whether nobody waits for it any more.
		 */
		std::atomic<bool> bIsLetGo = false;

		/**
		 * Writes the outcome, once.
		 */
		void Come(TValueOrError<FSound, FString>&& Result)
		{
			Outcome.Emplace(MoveTemp(Result));
			bIsThere = true;
		}
	};

	namespace
	{
		/**
		 * A track's sound, shared: the last who holds it is the game thread, which would
		 * stand still for as long as it takes to give so much memory back, so a task does.
		 */
		TSharedRef<const FSoundClip> Shared(FSoundClip&& Clip)
		{
			return MakeShareable(MakeUnique<FSoundClip>(MoveTemp(Clip)).Release(), [](FSoundClip* const Old) {
				UE::Tasks::Launch(UE_SOURCE_LOCATION, [Old = TUniquePtr<FSoundClip>(Old)]() mutable {
					Old.Reset();
				}, UE::Tasks::ETaskPriority::BackgroundNormal);
			});
		}
	}

	FTrackLoader::FTrackLoader(const TOptional<int32> Port, FSoundWorker Worker) : Port(Port), Worker(MoveTemp(Worker)), Scores(Port)
	{
	}

	FTrackLoader::~FTrackLoader()
	{
		Drop();
	}

	TOptional<FString> FTrackLoader::AddressOf(const int32 Port, const FStringView Id)
	{
		return FileFetch::AddressOf(Port, TEXTVIEW("/tracks/"), Id, TEXTVIEW("/sound.wav"));
	}

	void FTrackLoader::Load(const FPerihelionTrackLoad& Command, const TOptional<int32> SampleRate)
	{
		const FScoreIds Ids{.Track = Command.Track, .Music = Command.Music.Get(FString()), .Score = Command.Score.Get(FString())};
		Said.Failed.Empty();
		Said.FailedScore.Empty();
		Said.Failure.Empty();

		if (Wanted == Ids)
		{
			return;
		}

		// The music alone changes nothing that plays: it is the Score that lies over it.
		if (Ids.Track == Said.Loaded && Ids.Score == Said.Score && (Ids.Score.IsEmpty() || Ids.Music == Said.Music))
		{
			Drop();
			Said.Music = Ids.Music;
			return;
		}

		if (Come && Come->Ids != Ids)
		{
			Come.Reset();
		}

		// One that waits for its sound is not to be replaced by another that was asked for in between.
		if (Ids.Score.IsEmpty() || Come)
		{
			Scores.Drop();
		}
		else
		{
			Scores.Load(Ids);
		}

		if (Ready && Ready->Id != Ids.Track)
		{
			Ready.Reset();
		}

		if (AwaitedId != Ids.Track)
		{
			DropSound();

			if (!SoundOf(Ids.Track))
			{
				FetchSound(Ids.Track, SampleRate);
			}
		}

		Wanted = Ids;
		Said.Fetching = Ids.Track;
		Said.FetchingScore = Ids.Score;
	}

	void FTrackLoader::FetchSound(const FString& Id, const TOptional<int32> SampleRate)
	{
		const TSharedRef<FWork> Work = MakeShared<FWork>();
		Awaited = Work;
		AwaitedId = Id;

		if (!Port)
		{
			Work->Come(MakeError(FString(FileFetch::NobodyServes)));
			return;
		}

		Asked = FileFetch::Fetch(AddressOf(*Port, Id), {.MostBytes = SoundClips::MostWavBytes(LongestSeconds), .TimeoutSeconds = TimeoutSeconds}, [Work, SampleRate, Making = Worker](FileFetch::FOutcome&& File) {
			if (File.HasError())
			{
				Work->Come(MakeError(File.StealError()));
				return;
			}

			Making([Work, SampleRate, Bytes = File.StealValue()]() mutable {
				Make(Work, MoveTemp(Bytes), SampleRate);
			});
		});
	}

	void FTrackLoader::Make(const TSharedRef<FWork>& Work, TArray<uint8>&& File, const TOptional<int32> SampleRate)
	{
		TValueOrError<FSoundClip, FString> Read = SoundClips::OfWav(File, LongestSeconds);
		File.Empty();

		if (Read.HasError())
		{
			Work->Come(MakeError(Read.StealError()));
			return;
		}

		FSoundClip Clip = Read.StealValue();
		FSound Sound{.Seconds = Clip.Seconds()};

		if (SampleRate)
		{
			SoundClips::FadeOut(Clip);
			TOptional<FSoundClip> Played = Clip.SampleRate == *SampleRate ? MoveTemp(Clip) : SoundClips::ConvertedUnless(Clip, *SampleRate, Work->bIsLetGo);

			if (!Played)
			{
				return;
			}

			Sound.Clip = Shared(MoveTemp(*Played));
		}

		Work->Come(MakeValue(MoveTemp(Sound)));
	}

	void FTrackLoader::DropSound()
	{
		if (Awaited)
		{
			Awaited->bIsLetGo = true;
		}

		Asked = FileFetch::FFetch();
		Awaited.Reset();
		AwaitedId.Empty();
	}

	void FTrackLoader::Drop()
	{
		DropSound();
		Scores.Drop();
		Ready.Reset();
		Come.Reset();
		Wanted.Reset();
		Said.Fetching.Empty();
		Said.FetchingScore.Empty();
	}

	bool FTrackLoader::Unload()
	{
		const bool bWasLoaded = Loaded.IsSet();
		Drop();
		Loaded.Reset();
		Said = FPerihelionTrackState();

		return bWasLoaded;
	}

	void FTrackLoader::Fail(FString Why)
	{
		UE_LOGFMT(LogPerihelionStage, Warning, "The track {Track} is not loaded: {Reason}", Wanted->Track, Why);
		Said.Failed = Wanted->Track;
		Said.FailedScore = Wanted->Score;
		Said.Failure = MoveTemp(Why);
		Drop();
	}

	void FTrackLoader::TakeSound()
	{
		if (!Awaited || !Awaited->bIsThere)
		{
			return;
		}

		const TSharedRef<FWork> Work = Awaited.ToSharedRef();
		const FString Id = AwaitedId;
		DropSound();

		if (Work->Outcome->HasError())
		{
			Fail(Work->Outcome->StealError());
			return;
		}

		Ready = Work->Outcome->StealValue();
		Ready->Id = Id;
	}

	void FTrackLoader::TakeScore()
	{
		TOptional<FScoreLoader::FOutcome> Outcome = Scores.Take();

		// A Score that was asked for before the newest one plays until that is there, but not over another track.
		if (!Outcome || !Wanted || Outcome->Ids.Track != Wanted->Track)
		{
			return;
		}

		if (Outcome->Score.HasValue())
		{
			Come = FCome{.Ids = Outcome->Ids, .Score = Outcome->Score.StealValue()};
		}
		else if (Outcome->Ids == *Wanted)
		{
			Fail(Outcome->Score.StealError());
		}
	}

	const FTrackLoader::FSound* FTrackLoader::SoundOf(const FString& Id) const
	{
		for (const TOptional<FSound>* const Sound : {&Ready, &Loaded})
		{
			if (*Sound && (*Sound)->Id == Id)
			{
				return &Sound->GetValue();
			}
		}

		return nullptr;
	}

	FTrack FTrackLoader::Land(const FScoreIds& Ids, TSharedPtr<const FLoadedScore> Score)
	{
		const FSound Sound = *SoundOf(Ids.Track);
		Loaded = Sound;
		Said.Loaded = Ids.Track;
		Said.Music = Ids.Music;
		Said.Score = Ids.Score;

		if (Wanted == Ids)
		{
			Drop();
		}
		else
		{
			Come.Reset();
			Ready.Reset();
		}

		const double Seconds = Sound.Seconds;
		UE_LOGFMT(LogPerihelionStage, Display, "The track {Track} is loaded with {Score}: {Seconds} s of sound.", Ids.Track, Score ? TEXT("the Score ") + Ids.Score : FString(TEXT("the built-in Score")), Seconds);

		// The show to a Score begins with its first beat, which may
		// lie a little before the sound, and ends as the Score does.
		return {
			.Seconds = Score ? Score->LengthSeconds() : Sound.Seconds,
			.Sound = {.Clip = Sound.Clip, .StartsAt = Score ? Score->SoundStartsAt() : 0.0},
			.Score = MoveTemp(Score),
		};
	}

	TOptional<FTrack> FTrackLoader::Take()
	{
		TakeSound();
		TakeScore();

		if (!Wanted || !SoundOf(Wanted->Track))
		{
			return {};
		}

		if (Wanted->Score.IsEmpty())
		{
			return Land(FScoreIds(*Wanted), nullptr);
		}

		return Come ? Land(FScoreIds(Come->Ids), Come->Score) : TOptional<FTrack>();
	}

	TOptional<FTrack> FTrackLoader::Wait()
	{
		constexpr float Turn = 0.005f;
		TOptional<FTrack> Track = Take();

		while (!Track && Wanted)
		{
			// The engine hands an answer over as its manager takes its turn, which it does between two frames.
			FHttpModule::Get().GetHttpManager().Tick(Turn);
			FPlatformProcess::Sleep(Turn);
			Track = Take();
		}

		return Track;
	}

	const FPerihelionTrackState& FTrackLoader::State() const
	{
		return Said;
	}
}
