#include "Score/OpeningClips.h"

#include "Logging/StructuredLog.h"
#include "Misc/FileHelper.h"
#include "Misc/Paths.h"

#include "Clips/ClipMusic.h"
#include "Score/MeasuredMusic.h"
#include "Score/Opening.h"

namespace Perihelion
{
	namespace
	{
		/**
		 * The log of what the opening plays.
		 */
		DEFINE_LOG_CATEGORY_STATIC(LogPerihelionOpening, Log, All);

		/**
		 * The opening's beats as the music of a Track, which a Score is read and played for. It is no
		 * Track's, so the document names one of noughts alone, and it has nothing for a Clip to answer.
		 */
		TSharedRef<const FMeasuredMusic> OwnBeats()
		{
			constexpr int32 DigestLength = 64;
			static const TSharedRef<const FMeasuredMusic> Beats = MakeShared<const FMeasuredMusic>(FMeasuredMusic::FMeasured{
				.Track = FString::ChrN(DigestLength, TEXT('0')),
				.LengthSeconds = Opening::LengthSeconds,
				.Anchors = {{.Beat = 0.0, .Seconds = 0.0}},
				.Tempo = Opening::Tempo,
				.Energy = {0.0, 0.0},
			});

			return Beats;
		}
	}

	FOpeningClips::FOpeningClips() : FOpeningClips(FScoreDocument{.Palettes = {FPaletteChange()}})
	{
	}

	FOpeningClips::FOpeningClips(FScoreDocument Document) : Music(MakeShared<const FClipMusic>(OwnBeats(), MoveTemp(Document.Colors), MoveTemp(Document.Palettes))), Heads(Music, Document.Heads), Trusses(Music, Document.Trusses)
	{
	}

	TValueOrError<FScoreDocument, FRefusal> FOpeningClips::Read(const TConstArrayView<uint8> Bytes)
	{
		return ScoreReader::Read(Bytes, *OwnBeats());
	}

	FString FOpeningClips::File()
	{
		return FPaths::Combine(FPaths::ProjectDir(), TEXT("Scores/opening.score.json"));
	}

	const FOpeningClips& FOpeningClips::Get()
	{
		static const FOpeningClips Brought = []() {
			TArray<uint8> Bytes;
			FFileHelper::LoadFileToArray(Bytes, *File(), FILEREAD_Silent);
			TValueOrError<FScoreDocument, FRefusal> Document = Read(Bytes);

			if (Document.HasError())
			{
				UE_LOGFMT(LogPerihelionOpening, Error, "The opening plays without its lamps, since its Score {File} is not there or is refused: {Reason}", File(), Document.GetError().Message);

				return FOpeningClips();
			}

			return FOpeningClips(Document.StealValue());
		}();

		return Brought;
	}

	void FOpeningClips::Hang(const double Beat, const TArrayView<FTrussState> Poses) const
	{
		TArray<double, TInlineAllocator<MovingCarrierCount>> Above;

		for (int32 Index = 0; Index < MovingCarrierCount; ++Index)
		{
			const double Rest = FTrussPart::AtRest(Index).Height;
			Above.Add(Poses[Index].Height - Rest);
			Poses[Index].Height = Rest;
		}

		Trusses.ShowOver(Beat, Poses);

		for (int32 Index = 0; Index < MovingCarrierCount; ++Index)
		{
			Poses[Index].Height += Above[Index];
		}
	}

	void FOpeningClips::Light(const double Beat, const TArrayView<FFixtureState> Dark) const
	{
		Heads.ShowOver(Beat, Dark);
	}
}
