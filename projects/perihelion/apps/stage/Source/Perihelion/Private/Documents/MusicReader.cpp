#include "Documents/MusicReader.h"

#include "Documents/DocumentShapes.h"
#include "Documents/OnsetNames.h"
#include "Documents/OpenedDocument.h"
#include "Score.h"
#include "Score/ScoreLimits.h"
#include "Stage/CommandFields.h"
#include "Stage/StoredPresets.h"

namespace Perihelion::MusicReader
{
	using OpenedDocument::Breaking;

	namespace
	{
		/**
		 * How close to each other two anchors may be, beats.
		 */
		constexpr double ClosestAnchors = 0.0625;

		/**
		 * The slowest the music goes, beats a minute.
		 */
		constexpr double SlowestTempo = 20.0;

		/**
		 * What a tempo between two anchors may be past the limits by the rounding of their seconds, beats a minute.
		 */
		constexpr double TempoRounding = 1e-6;

		/**
		 * How many values of the energy there may be a second.
		 */
		constexpr double EnergyRate = 4.0;

		/**
		 * What a document of the right shape measured.
		 */
		FMeasuredMusic::FMeasured MeasuredIn(const FJsonObject& Document)
		{
			const FJsonObject& Grid = *Document.GetObjectField(TEXT("Grid"));

			FMeasuredMusic::FMeasured Measured;
			Measured.Track = Document.GetStringField(TEXT("Track"));
			Measured.LengthSeconds = Document.GetNumberField(TEXT("LengthSeconds"));
			Measured.Tempo = Grid.GetNumberField(TEXT("Tempo"));

			for (const TSharedPtr<FJsonValue>& Each : Grid.GetArrayField(TEXT("Anchors")))
			{
				const FJsonObject& Anchor = *Each->AsObject();
				Measured.Anchors.Add({.Beat = Anchor.GetNumberField(TEXT("Beat")), .Seconds = Anchor.GetNumberField(TEXT("Seconds"))});
			}

			for (const TSharedPtr<FJsonValue>& Each : Document.GetArrayField(TEXT("Onsets")))
			{
				const FJsonObject& Onset = *Each->AsObject();
				Measured.Onsets.Add({.Kind = OnsetNames::Named(Onset.GetStringField(TEXT("Kind"))), .Seconds = Onset.GetNumberField(TEXT("Seconds")), .Strength = Onset.GetNumberField(TEXT("Strength"))});
			}

			for (const TSharedPtr<FJsonValue>& Value : Document.GetArrayField(TEXT("Energy")))
			{
				Measured.Energy.Add(Value->AsNumber());
			}

			return Measured;
		}

		/**
		 * Why the anchors make no grid: they are out of order, or
		 * the music would go too slowly or too fast between two.
		 */
		TOptional<FRefusal> RefusalOfAnchors(const TConstArrayView<FGridAnchor> Anchors)
		{
			if (Anchors[0].Beat != 0.0)
			{
				return Breaking(TEXT("anchors-in-order"), TEXT("Grid.Anchors[0].Beat"), FString::Printf(TEXT(" is %.10g; the first anchor is beat 0, where the Show starts"), Anchors[0].Beat));
			}

			// A tempo is known only between anchors in their order, so all of them are told to be out of it first.
			for (int32 Index = 1; Index < Anchors.Num(); ++Index)
			{
				if (Anchors[Index].Beat - Anchors[Index - 1].Beat < ClosestAnchors)
				{
					return Breaking(TEXT("anchors-in-order"), FString::Printf(TEXT("Grid.Anchors[%d].Beat"), Index),
						FString::Printf(TEXT(" is %.10g, less than %.10g beats after the anchor before it, at beat %.10g"), Anchors[Index].Beat, ClosestAnchors, Anchors[Index - 1].Beat));
				}
			}

			for (int32 Index = 1; Index < Anchors.Num(); ++Index)
			{
				const double Lasting = Anchors[Index].Seconds - Anchors[Index - 1].Seconds;
				const double Tempo = Lasting > 0.0 ? (Anchors[Index].Beat - Anchors[Index - 1].Beat) * 60.0 / Lasting : 0.0;

				if (Tempo < SlowestTempo - TempoRounding || Tempo > ScoreLimits::FastestTempo + TempoRounding)
				{
					return Breaking(TEXT("grid-tempo"), FString::Printf(TEXT("Grid.Anchors[%d].Seconds"), Index),
						FString::Printf(TEXT(" is %.10g, so the music would go at no %.10g to %.10g beats a minute from the anchor before it, at %.10g seconds"), Anchors[Index].Seconds, SlowestTempo, ScoreLimits::FastestTempo, Anchors[Index - 1].Seconds));
				}
			}

			return {};
		}

		/**
		 * Why the sounds are not in the order of time, or not all within the sound.
		 */
		TOptional<FRefusal> RefusalOfOnsets(const TConstArrayView<FMeasuredOnset> Onsets, const double LengthSeconds)
		{
			for (int32 Index = 0; Index < Onsets.Num(); ++Index)
			{
				const double Seconds = Onsets[Index].Seconds;
				const FString Path = FString::Printf(TEXT("Onsets[%d].Seconds"), Index);

				if (Index > 0 && Seconds < Onsets[Index - 1].Seconds)
				{
					return Breaking(TEXT("onsets-in-order"), Path, FString::Printf(TEXT(" is %.10g, before the Onset listed before it, at %.10g seconds"), Seconds, Onsets[Index - 1].Seconds));
				}

				if (Seconds > LengthSeconds)
				{
					return Breaking(TEXT("onsets-in-order"), Path, FString::Printf(TEXT(" is %.10g, and the sound ends at %.10g seconds"), Seconds, LengthSeconds));
				}
			}

			return {};
		}

		/**
		 * Why what was measured does not fit together, each of its values being right by itself.
		 */
		TOptional<FRefusal> RefusalOf(const FMeasuredMusic::FMeasured& Measured)
		{
			if (TOptional<FRefusal> Refusal = RefusalOfAnchors(Measured.Anchors))
			{
				return Refusal;
			}

			if (TOptional<FRefusal> Refusal = RefusalOfOnsets(Measured.Onsets, Measured.LengthSeconds))
			{
				return Refusal;
			}

			if (const double Most = FMath::Max(Measured.LengthSeconds * EnergyRate + 1.0, 2.0); Measured.Energy.Num() > Most)
			{
				return Breaking(TEXT("slow-energy"), TEXT("Energy"), FString::Printf(TEXT(" lists %d values; it takes %.10g a second at most, for %.10g seconds"), Measured.Energy.Num(), EnergyRate, Measured.LengthSeconds));
			}

			return {};
		}

		/**
		 * Why a show over the music would not start with it, or last too long.
		 */
		TOptional<FRefusal> RefusalOfShow(const FMeasuredMusic& Music)
		{
			const double Start = Music.TrackSecondsAt(0.0);

			if (Start > 0.0 || Music.TrackSecondsAt(Score::BeatsPerBar) <= 0.0)
			{
				return Breaking(TEXT("sound-start"), TEXT("Grid.Anchors[0].Seconds"), FString::Printf(TEXT(" is %.10g; the sound starts within the first %d beats of the Show"), Start, Score::BeatsPerBar));
			}

			if (Music.ShowSeconds() > ScoreLimits::LongestScoreSeconds)
			{
				return Breaking(TEXT("sound-length"), TEXT("LengthSeconds"), FString::Printf(TEXT(" has the sound end %.10g seconds after the Show's start, and a Score lasts %.10g at most"), Music.ShowSeconds(), ScoreLimits::LongestScoreSeconds));
			}

			return {};
		}
	}

	TValueOrError<FMeasuredMusic, FRefusal> Read(const TConstArrayView<uint8> Bytes)
	{
		const TValueOrError<TSharedRef<FJsonObject>, FRefusal> Document = OpenedDocument::Of(Bytes, MostBytes, DocumentShapes::MusicVersion);

		if (Document.HasError())
		{
			return MakeError(Document.GetError());
		}

		// The music names no preset and no drawing.
		const FColorPresets Colors;
		const FScreenPresets Screens;
		const FScreenDrawings Drawings;
		const FStoredPresets None{.Colors = Colors, .Screens = Screens, .Drawings = Drawings};

		if (TOptional<FRefusal> Refusal = DocumentShape::RefusalOf(DocumentShapes::Music(), FJsonValueObject(Document.GetValue()), FString(), {.Presets = None, .Capitals = ESearchCase::CaseSensitive, .bNamesRules = true}))
		{
			return MakeError(MoveTemp(*Refusal));
		}

		FMeasuredMusic::FMeasured Measured = MeasuredIn(*Document.GetValue());

		if (TOptional<FRefusal> Refusal = RefusalOf(Measured))
		{
			return MakeError(MoveTemp(*Refusal));
		}

		FMeasuredMusic Music(MoveTemp(Measured));

		if (TOptional<FRefusal> Refusal = RefusalOfShow(Music))
		{
			return MakeError(MoveTemp(*Refusal));
		}

		return MakeValue(MoveTemp(Music));
	}
}
