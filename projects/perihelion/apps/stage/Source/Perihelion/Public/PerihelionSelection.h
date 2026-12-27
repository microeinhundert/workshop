#pragma once

#include "CoreMinimal.h"

#include "PerihelionSelectionOrder.h"

#include "PerihelionSelection.generated.h"

/**
 * Which of the heads, projectors or LED panels an entry names it programs, and the place each has in a spread of values
 * or a phaser. What is counted is numbered from 0, and the rules apply one after another in the order of the fields,
 * each to what the one before it left: two that pick, one that lets neighbours share a place, one that mirrors the
 * places and one that repeats them. Without any, each head has a place of its own. Remote Control refuses a selection
 * that picks nothing.
 */
USTRUCT(BlueprintType)
struct PERIHELION_API FPerihelionSelection
{
	GENERATED_BODY()

	/**
	 * What is counted.
	 */
	UPROPERTY()
	EPerihelionSelectionOrder Order = EPerihelionSelectionOrder::Heads;

	/**
	 * How far on the next one picked is, from 1: 1 picks all, 2 every second.
	 */
	UPROPERTY()
	int32 Every = 1;

	/**
	 * The first one picked, from 0.
	 */
	UPROPERTY()
	int32 Offset = 0;

	/**
	 * How many neighbours share a place, from 1.
	 */
	UPROPERTY()
	int32 Blocks = 1;

	/**
	 * Into how many parts of one length the places are cut, from 1; every second part runs backwards, so 2 mirrors the
	 * places about the middle. What does not fill a part is the last part's.
	 */
	UPROPERTY()
	int32 Wings = 1;

	/**
	 * After how many places they start again, from 1; 0 never starts them again.
	 */
	UPROPERTY()
	int32 Groups = 0;

	/**
	 * Whether the wings that run backwards turn the pan the other way, so that the two sides of the stage mirror each
	 * other.
	 */
	UPROPERTY()
	bool bIsPanMirrored = false;

	/**
	 * Whether they turn the tilt the other way: a projector's tilt, and what a swing adds to a head's. The tilt of a
	 * head counts from its base's axis and has no other way to turn.
	 */
	UPROPERTY()
	bool bIsTiltMirrored = false;

	/**
	 * Whether two selections are the same, rule for rule.
	 */
	bool operator==(const FPerihelionSelection& Other) const = default;
};
