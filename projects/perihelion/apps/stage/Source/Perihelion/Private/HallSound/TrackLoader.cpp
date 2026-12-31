#include "HallSound/TrackLoader.h"

#include <atomic>

#include "Logging/StructuredLog.h"
#include "Tasks/Task.h"

#include "Stage/StageLog.h"

namespace Perihelion
{
	/**
	 * A track that is being made ready, shared by who waits for it and who makes it.
	 */
	struct FTrackLoader::FWork
	{
		/**
		 * The track, or why there is none. Written once, by the game thread or by the
		 * task, before `bIsThere` is set; read by the game thread alone, after it.
		 */
		TOptional<TValueOrError<FTrack, FString>> Outcome;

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
		void Come(TValueOrError<FTrack, FString>&& Result)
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

	FTrackLoader::FTrackLoader(const TOptional<int32> Port, FSoundWorker Worker) : Port(Port), Worker(MoveTemp(Worker))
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
		const FString Music = Command.Music.Get(FString());
		Said.Failed.Empty();
		Said.Failure.Empty();

		if (Command.Track == Said.Fetching)
		{
			AwaitedMusic = Music;
			return;
		}

		Drop();

		if (Command.Track == Said.Loaded)
		{
			Said.Music = Music;
			return;
		}

		Said.Fetching = Command.Track;
		AwaitedMusic = Music;
		const TSharedRef<FWork> Work = MakeShared<FWork>();
		Awaited = Work;

		if (!Port)
		{
			Work->Come(MakeError(FString(TEXT("Nobody serves files to this stage: it is started by the Launcher, or with a folder to serve."))));
			return;
		}

		Asked = FileFetch::Fetch(AddressOf(*Port, Command.Track), {.MostBytes = SoundClips::MostWavBytes(LongestSeconds), .TimeoutSeconds = TimeoutSeconds}, [Work, SampleRate, Making = Worker](FileFetch::FOutcome&& File) {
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
		FTrack Track{.Seconds = Clip.Seconds()};

		if (SampleRate)
		{
			SoundClips::FadeOut(Clip);
			TOptional<FSoundClip> Played = Clip.SampleRate == *SampleRate ? MoveTemp(Clip) : SoundClips::ConvertedUnless(Clip, *SampleRate, Work->bIsLetGo);

			if (!Played)
			{
				return;
			}

			Track.Clip = Shared(MoveTemp(*Played));
		}

		Work->Come(MakeValue(MoveTemp(Track)));
	}

	void FTrackLoader::Drop()
	{
		if (Awaited)
		{
			Awaited->bIsLetGo = true;
		}

		Asked = FileFetch::FFetch();
		Awaited.Reset();
		AwaitedMusic.Empty();
		Said.Fetching.Empty();
	}

	bool FTrackLoader::Unload()
	{
		const bool bWasLoaded = !Said.Loaded.IsEmpty();
		Drop();
		Said = FPerihelionTrackState();

		return bWasLoaded;
	}

	TOptional<FTrack> FTrackLoader::Take()
	{
		if (!Awaited || !Awaited->bIsThere)
		{
			return {};
		}

		const TSharedRef<FWork> Work = Awaited.ToSharedRef();
		const FString Id = Said.Fetching;
		const FString Music = AwaitedMusic;
		Drop();

		if (Work->Outcome->HasError())
		{
			Said.Failed = Id;
			Said.Failure = Work->Outcome->StealError();
			UE_LOGFMT(LogPerihelionStage, Warning, "The track {Track} is not loaded: {Reason}", Id, Said.Failure);
			return {};
		}

		FTrack Track = Work->Outcome->StealValue();
		Said.Loaded = Id;
		Said.Music = Music;
		const double Seconds = Track.Seconds;
		UE_LOGFMT(LogPerihelionStage, Display, "The track {Track} is loaded: {Seconds} s of sound.", Id, Seconds);

		return Track;
	}

	const FPerihelionTrackState& FTrackLoader::State() const
	{
		return Said;
	}
}
