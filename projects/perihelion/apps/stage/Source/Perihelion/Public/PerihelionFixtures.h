#pragma once

#include "CoreMinimal.h"

#include "PerihelionFixtures.generated.h"

/** The rig's fixture groups, in the order of their fixtures' ids. */
UENUM(BlueprintType)
enum class EPerihelionFixtureGroup : uint8
{
	/** The 55 fixtures along the front edge of the stage, ids 0 to 54. */
	Apron UMETA(DisplayName = "Apron"),

	/** The 65 fixtures of the rear row, ids 55 to 119. */
	Rear UMETA(DisplayName = "Rear"),

	/** The 49 fixtures on the seven rails over the stage, seven per rail from the audience's left, ids 120 to 168. */
	Rails UMETA(DisplayName = "Rails"),

	/** The 26 fixtures on the two side ladders, the left ladder's 13 from the bottom first, as the audience sees them, ids 169 to 194. */
	Ladders UMETA(DisplayName = "Ladders"),

	/** The 29 fixtures of the back row, ids 195 to 223. */
	Back UMETA(DisplayName = "Back"),

	/** The 48 fixtures on the first bank of flown battens, nearest the stage, eight per batten, ids 224 to 271. */
	FlownBank1 UMETA(DisplayName = "FlownBank1"),

	/** The 32 fixtures on the second bank of flown battens, ids 272 to 303. */
	FlownBank2 UMETA(DisplayName = "FlownBank2"),

	/** The 48 fixtures on the third bank of flown battens, ids 304 to 351. */
	FlownBank3 UMETA(DisplayName = "FlownBank3"),

	/** The 32 fixtures on the fourth bank of flown battens, farthest out over the audience, ids 352 to 383. */
	FlownBank4 UMETA(DisplayName = "FlownBank4"),
};

namespace Perihelion::FixtureGroups
{
	/** The fixtures of the rig, every group together. */
	inline constexpr int32 FixtureCount = 384;

	/** The fixture groups, `EPerihelionFixtureGroup`'s values. */
	inline constexpr int32 GroupCount = 9;

	/** How many fixtures each group holds, in the order of `EPerihelionFixtureGroup`. */
	inline constexpr int32 Sizes[GroupCount] = {55, 65, 49, 26, 29, 48, 32, 48, 32};

	/** The id of a group's first fixture: the ids run through the groups in their order. */
	PERIHELION_API int32 FirstId(EPerihelionFixtureGroup Group);
}

/**
 * The parameters the programmer holds on a fixture. Every field is optional: a field left out keeps what the programmer held before, and a parameter the programmer never held follows playback
 * until it does. A value outside its range is clamped into it.
 */
USTRUCT(BlueprintType)
struct PERIHELION_API FPerihelionFixtureParameters
{
	GENERATED_BODY()

	/** The head's pan, degrees, -270 to 270, about the axis of its base; 0 faces the audience, positive turns to the audience's left as the head is seen from its base. */
	UPROPERTY()
	TOptional<double> Pan;

	/** The head's tilt, degrees, -135 to 135, away from the axis of its base: 0 shines straight out of the base (down for a hung fixture, up for one standing), positive toward the pan's front. */
	UPROPERTY()
	TOptional<double> Tilt;

	/**
	 * A point to aim at, in the stage plan: metres across the stage (positive to the audience's right), up from the hall floor, and toward the audience (positive) from the centre line. The head
	 * turns to face the point wherever its rail or flown batten moves. Programming a target clears a programmed pan and tilt, and programming either of those clears the target.
	 */
	UPROPERTY()
	TOptional<FVector> Target;

	/** The intensity, 0 (dark) to 1 (full). */
	UPROPERTY()
	TOptional<double> Dimmer;

	/** The colour, linear RGB, each channel 0 to 1; alpha is ignored. */
	UPROPERTY()
	TOptional<FLinearColor> Color;

	/** The beam angle, degrees, 2 to 50: narrow for a pencil beam, wide for a wash. */
	UPROPERTY()
	TOptional<double> Zoom;

	/** The strobe's rate, flashes per second, 0 to 25; 0 is an open shutter. */
	UPROPERTY()
	TOptional<double> Strobe;
};

/**
 * Which fixtures to program and with what: one entry of `FPerihelionFixtures`. A fixture is named by its id, or by its group and its index within the group; a group without an index names every
 * fixture of the group. An entry that names no fixture of the rig is skipped.
 */
USTRUCT(BlueprintType)
struct PERIHELION_API FPerihelionFixture
{
	GENERATED_BODY()

	/** The fixture's id, 0 to 383, across every group; where set, it wins over the group and the index. */
	UPROPERTY()
	TOptional<int32> Id;

	/** The fixture's group. */
	UPROPERTY()
	TOptional<EPerihelionFixtureGroup> Group;

	/** The fixture's index within its group, from 0; left out, the entry names the whole group. */
	UPROPERTY()
	TOptional<int32> Index;

	/** What to program on the fixtures named. */
	UPROPERTY()
	FPerihelionFixtureParameters Parameters;
};

/** What to program on some or all fixtures: the command of `APerihelionStage::SetFixtures`. Entries apply in order, so a later entry wins where two name the same fixture. */
USTRUCT(BlueprintType)
struct PERIHELION_API FPerihelionFixtures
{
	GENERATED_BODY()

	/** The entries. */
	UPROPERTY()
	TArray<FPerihelionFixture> Fixtures;
};
