#pragma once

#include "CoreMinimal.h"

#include "PerihelionFixtureGroup.h"
#include "PerihelionFixtureParameters.h"

#include "PerihelionFixture.generated.h"

/**
 * Which heads to program and with what: one entry of `FPerihelionFixtures`. A head is named by its id, or by its group and its index within the group; a group without an index names every head of
 * the group. Remote Control refuses an id outside 0 to 383 and an index past the largest group's last
 * head; an index past a smaller group's last head names no head, and the entry is skipped.
 */
USTRUCT(BlueprintType)
struct PERIHELION_API FPerihelionFixture
{
	GENERATED_BODY()

	/** The head's id, 0 to 383, its place in `RigLayout::Fixtures()`; where set, it wins over the group and the index. */
	UPROPERTY()
	TOptional<int32> Id;

	/** The head's group. */
	UPROPERTY()
	TOptional<EPerihelionFixtureGroup> Group;

	/** The head's index within its group, from 0; left out, the entry names the whole group. */
	UPROPERTY()
	TOptional<int32> Index;

	/** What to program on the heads named. */
	UPROPERTY()
	FPerihelionFixtureParameters Parameters;
};
