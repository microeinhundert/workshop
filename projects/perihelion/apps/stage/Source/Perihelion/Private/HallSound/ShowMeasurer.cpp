#include "HallSound/ShowMeasurer.h"

#include "HallSound/SoundClip.h"
#include "HallSound/TrackLoader.h"

namespace Perihelion
{
	FShowMeasurer::FShowMeasurer(const TOptional<int32> Port, FSoundWorker Worker, TArray<FPerihelionShowTrack> InTracks) : Tracks(MoveTemp(InTracks)), Scores(Port, MoveTemp(Worker))
	{
		for (const FPerihelionShowTrack& Track : Tracks)
		{
			if (Heads.Contains(Track.Track))
			{
				continue;
			}

			FHead& Head = Heads.Add(Track.Track);

			if (!Port)
			{
				Head.Seconds->Emplace(MakeError(FString(FileFetch::NobodyServes)));
				continue;
			}

			/**
			 * Whether the bytes that came say how long the sound is, or that they are none.
			 */
			const auto IsHead = [](const TConstArrayView<uint8> Bytes) {
				return SoundClips::WavHeadOf(Bytes, FTrackLoader::LongestSeconds).IsSet();
			};

			Head.Fetch = FileFetch::Fetch(
				FTrackLoader::AddressOf(*Port, Track.Track), {.MostBytes = SoundClips::MostWavBytes(FTrackLoader::LongestSeconds), .TimeoutSeconds = FTrackLoader::TimeoutSeconds, .IsEnough = IsHead}, [Seconds = Head.Seconds](FileFetch::FOutcome&& File) {
				if (File.HasError())
				{
					Seconds->Emplace(MakeError(File.StealError()));
					return;
				}

				TOptional<TValueOrError<SoundClips::FWavHead, FString>> Read = SoundClips::WavHeadOf(File.GetValue(), FTrackLoader::LongestSeconds);

				if (!Read || Read->HasError())
				{
					Seconds->Emplace(MakeError(Read ? Read->StealError() : FString(SoundClips::CutOff)));
					return;
				}

				Seconds->Emplace(MakeValue(Read->GetValue().Seconds()));
			});
		}
	}

	FScoreIds FShowMeasurer::IdsOf(const FPerihelionShowTrack& Track)
	{
		return {.Track = Track.Track, .Music = Track.Music.Get(FString()), .Score = Track.Score.Get(FString())};
	}

	FShowMeasurer::FOutcome FShowMeasurer::FailedAt(const int32 Place, const FString& Why)
	{
		return MakeError(FString::Printf(TEXT("Tracks[%d] cannot be played: %s"), Place, *Why));
	}

	TOptional<FShowMeasurer::FOutcome> FShowMeasurer::Take()
	{
		for (const TPair<FString, FHead>& Head : Heads)
		{
			if (!Head.Value.Seconds->IsSet())
			{
				return {};
			}
		}

		for (int32 Place = 0; Place < Tracks.Num(); ++Place)
		{
			if (const TValueOrError<double, FString>& Seconds = **Heads[Tracks[Place].Track].Seconds; Seconds.HasError())
			{
				return FailedAt(Place, Seconds.GetError());
			}
		}

		while (Measured.Num() < Tracks.Num())
		{
			const int32 Place = Measured.Num();
			const FPerihelionShowTrack& Track = Tracks[Place];
			FTrackMeasure Measure{.SoundSeconds = (*Heads[Track.Track].Seconds)->GetValue()};

			if (Track.Score)
			{
				const FScoreIds Ids = IdsOf(Track);
				const int32 Before = Tracks.IndexOfByPredicate([&Ids](const FPerihelionShowTrack& Other) {
					return IdsOf(Other) == Ids;
				});

				if (Before < Place)
				{
					Measure.StartsAt = Measured[Before].StartsAt;
				}
				else
				{
					Scores.Load(Ids);
					const TOptional<FScoreLoader::FOutcome> Score = Scores.Take();

					if (!Score)
					{
						return {};
					}

					if (Score->Score.HasError())
					{
						return FailedAt(Place, Score->Score.GetError());
					}

					Measure.StartsAt = Score->Score.GetValue()->SoundStartsAt();
				}
			}

			Measured.Add(Measure);
		}

		return FOutcome(MakeValue(Measured));
	}
}
