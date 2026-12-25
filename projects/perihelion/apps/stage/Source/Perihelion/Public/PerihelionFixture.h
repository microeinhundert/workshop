#pragma once

#include "CoreMinimal.h"

#include "PerihelionFixtureGroup.h"
#include "PerihelionFixtureParameters.h"
#include "PerihelionSelection.h"

#include "PerihelionFixture.generated.h"

/**
 * Which heads to program and with what: one entry of `FPerihelionFixtures`. A head is named by its id, or by its group
 * and its index within the group; a group without an index names every head of the group. Remote Control refuses an id
 * outside 0 to 497, an index outside its group's heads, naming the group and its size, and an index without a group,
 * which counts nothing.
 */
USTRUCT(BlueprintType)
struct PERIHELION_API FPerihelionFixture
{
	GENERATED_BODY()

	/**
	 * The head's id, 0 to 497 (`FixtureCount` less one), its place in `RigLayout::Fixtures()`; where set, it wins over
	 * the group and the index.
	 */
	UPROPERTY()
	TOptional<int32> Id;

	/**
	 * The head's group.
	 */
	UPROPERTY()
	TOptional<EPerihelionFixtureGroup> Group;

	/**
	 * The head's index within its group, from 0 to the group's size less one, line after line from the audience's left
	 * and within a line from the audience's left or from the floor up; it comes with the group, and left out, the entry
	 * names the whole group.
	 */
	UPROPERTY()
	TOptional<int32> Index;

	/**
	 * Which of the heads named it programs, and the place each has in a spread or a phaser.
	 */
	UPROPERTY()
	FPerihelionSelection Selection;

	/**
	 * What to program on the heads named.
	 */
	UPROPERTY()
	FPerihelionFixtureParameters Parameters;
};
