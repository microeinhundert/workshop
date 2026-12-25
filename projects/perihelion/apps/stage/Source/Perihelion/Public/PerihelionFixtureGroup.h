#pragma once

#include "CoreMinimal.h"

#include "PerihelionFixtureGroup.generated.h"

/**
 * The rig's fixture groups, in the order of their fixtures' ids: `EFixtureGroup` (`RigLayout.h`).
 */
UENUM(BlueprintType)
enum class EPerihelionFixtureGroup : uint8
{
	/**
	 * The 55 heads along the front edge of the stage, ids 0 to 54.
	 */
	Apron UMETA(DisplayName = "Apron"),

	/**
	 * The 65 heads of the rear truss, ids 55 to 119.
	 */
	RearTruss UMETA(DisplayName = "RearTruss"),

	/**
	 * The 49 heads on the seven rails over the stage, seven per rail from the audience's left, ids 120 to 168.
	 */
	Rails UMETA(DisplayName = "Rails"),

	/**
	 * The 26 heads on the two side ladders, the left ladder's 13 from the floor up first, ids 169 to 194.
	 */
	Ladders UMETA(DisplayName = "Ladders"),

	/**
	 * The 29 heads of the back row, ids 195 to 223.
	 */
	BackRow UMETA(DisplayName = "BackRow"),

	/**
	 * The 48 heads on the front bank of flown battens, nearest the stage, eight per batten, ids 224 to 271.
	 */
	FlownFront UMETA(DisplayName = "FlownFront"),

	/**
	 * The 32 heads on the second bank, ids 272 to 303.
	 */
	FlownSecond UMETA(DisplayName = "FlownSecond"),

	/**
	 * The 48 heads on the third bank, ids 304 to 351.
	 */
	FlownThird UMETA(DisplayName = "FlownThird"),

	/**
	 * The 32 heads on the rear bank, farthest out over the audience, ids 352 to 383.
	 */
	FlownRear UMETA(DisplayName = "FlownRear"),

	/**
	 * The 114 heads of the ten gap columns in the backdrop's gaps, column by column from the audience's left, each from
	 * the floor up, ids 384 to 497.
	 */
	GapColumns UMETA(DisplayName = "GapColumns"),
};
