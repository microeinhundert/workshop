#pragma once

#if WITH_DEV_AUTOMATION_TESTS

#include "CoreMinimal.h"
#include "Dom/JsonObject.h"

#include "Score/LoadedScore.h"
#include "Stage/CommandFields.h"

/**
 * The example documents of the format (`packages/score/examples`), read from there and from no copy, and what a Spec
 * makes of them: one with a value changed, or a Score of its own.
 */
namespace Perihelion::ScoreExamples
{
	/**
	 * The names of the pairs, each a `<name>.score.json` over a `<name>.music.json`.
	 */
	inline constexpr const TCHAR* Pairs[] = {TEXT("short"), TEXT("tempo-change"), TEXT("moments")};

	/**
	 * The bytes of one of the files, by its name; none where it is missing.
	 */
	TArray<uint8> Bytes(const FString& File);

	/**
	 * What one of the files holds, for the caller alone.
	 */
	TSharedRef<FJsonObject> Json(const FString& File);

	/**
	 * An object as the bytes of a file.
	 */
	TArray<uint8> BytesOf(const TSharedRef<FJsonObject>& Json);

	/**
	 * What a text of one JSON object holds.
	 */
	TSharedRef<FJsonObject> Parsed(const FString& Text);

	/**
	 * Sets the value at a path of a document (`Lanes[0].Clips[2].StartBeat`) to what a text of JSON holds. One
	 * past the end of a list is added to it, and an empty text takes away what is there.
	 */
	void Set(const TSharedRef<FJsonObject>& Json, const FString& Path, const FString& Text);

	/**
	 * The music and the Score of a pair, played together; both have to be right.
	 */
	TSharedRef<const FLoadedScore> Load(const TSharedRef<FJsonObject>& Music, const TSharedRef<FJsonObject>& Score);

	/**
	 * A pair of the examples.
	 */
	TSharedRef<const FLoadedScore> LoadPair(const FString& Name);

	/**
	 * The Score of a pair with these Lanes and Looks in place of its own, each the text of one.
	 */
	TSharedRef<const FLoadedScore> LoadLanes(const TArray<FString>& Lanes, const TArray<FString>& Looks = {}, const FString& Pair = TEXT("short"));

	/**
	 * A Clip as a document has it: what it is from a beat on for some beats, with its fades.
	 */
	FString ClipOf(const TCHAR* Id, double Start, double Length, double FadeIn, double FadeOut, const FString& Content);

	/**
	 * A Lane of a kind with some Clips, one after the other.
	 */
	FString LaneOf(const FString& Kind, const TCHAR* Id, const TArray<FString>& Clips);

	/**
	 * What a Score shows at a beat of its own.
	 */
	FShowFrame FrameAtBeat(const FLoadedScore& Score, double Beat);

	/**
	 * The entries of a Clip, a list as text, as the desk would take them.
	 */
	template <typename EntryType> TArray<EntryType> EntriesOf(const FString& Entries)
	{
		const TSharedRef<FJsonObject> Held = Parsed(TEXT("{\"Entries\":") + Entries + TEXT("}"));
		TArray<EntryType> Read;

		for (const TSharedPtr<FJsonValue>& Entry : Held->GetArrayField(TEXT("Entries")))
		{
			Read.Add(CommandFields::Read<EntryType>(*Entry->AsObject()));
		}

		return Read;
	}

	/**
	 * A Score of 15 minutes with 3,500 Clips, and the music for it, whose tempo changes. Every group of heads plays
	 * over washes, with phasers, swings, entries for single heads and reactions to a hi-hat that sounds 16 times a
	 * second, which most lamps ring on from for 16 beats, and the lasers, the Strobes, the Pixel lines, the rails and
	 * the flown battens play all the while beside them. Two Lanes of the Screens cross from Clip to Clip at once, with
	 * as many pictures on every panel as one may have, and the flames, the sparks, the jets and the smoke fire at the
	 * start of each. Two Lanes of Looks fade over each other all the while, and the confetti is thrown near the end.
	 */
	TPair<TSharedRef<FJsonObject>, TSharedRef<FJsonObject>> Longest();
}

#endif
