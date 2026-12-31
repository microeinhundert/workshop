#pragma once

#if WITH_DEV_AUTOMATION_TESTS

#include "CoreMinimal.h"
#include "Dom/JsonObject.h"

#include "Score/LoadedScore.h"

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
	 * A Score of 15 minutes with 2,000 Clips on the heads, and the music for it, whose tempo changes. Every group plays
	 * over washes, with phasers, swings, reactions to a music full of Onsets and entries for single heads.
	 */
	TPair<TSharedRef<FJsonObject>, TSharedRef<FJsonObject>> Longest();
}

#endif
