#pragma once

#include "CoreMinimal.h"
#include "Engine/DataAsset.h"

#include "PerihelionPerformer.generated.h"

class UAnimSequence;
class USkeletalMesh;

/**
 * What the performer does at the decks, one clip each: the body's groove and its look up at the crowd, then the hands'
 * work, which only the arms take. The hands' clips are recorded on the groove's body, so laid over it at the same beat
 * they land exactly on the controls they hold.
 */
UENUM()
enum class EPerihelionPerformerMove : uint8
{
	/**
	 * Knees giving on the beat, the trunk over the desk, the head nodding, looking down at the decks.
	 */
	Groove,

	/**
	 * The groove with the head raised to the crowd: only the neck and head differ from `Groove`.
	 */
	LookUp,

	/**
	 * The left hand nudging the inner left player's jog wheel along its rim, the right resting on the crossfader.
	 */
	NudgeJog,

	/**
	 * The right hand riding a channel fader, the left resting on the jog wheel.
	 */
	RideFader,

	/**
	 * The right hand thrown up over the head on the beat, the left on the jog wheel.
	 */
	HandUp,

	/**
	 * The right hand on its way from the crossfader to over the head, out past the face, over the clip's first beat,
	 * and the same way back over its second.
	 */
	RaiseHand,
};

/**
 * The moves of `EPerihelionPerformerMove`.
 */
inline constexpr int32 PerihelionPerformerMoveCount = static_cast<int32>(EPerihelionPerformerMove::RaiseHand) + 1;

/**
 * One move's clip, on the performer's skeleton.
 */
USTRUCT()
struct FPerihelionPerformerClip
{
	GENERATED_BODY()

	/**
	 * Which move it is.
	 */
	UPROPERTY()
	EPerihelionPerformerMove Move = EPerihelionPerformerMove::Groove;

	/**
	 * The clip, recorded at the score's tempo.
	 */
	UPROPERTY()
	TObjectPtr<UAnimSequence> Clip;

	/**
	 * The beats it loops over, on the score's downbeats.
	 */
	UPROPERTY()
	float LoopBeats = 2.0f;

	/**
	 * Whether only the arms take it.
	 */
	UPROPERTY()
	bool bIsArmsOnly = false;
};

/**
 * The performer the Generator wrote: a body standing at the decks and its moves. Behind it the performer's cast
 * (`PerformerCast` in the editor module) delivers the body and records the moves, so the runtime never sees where the
 * performer came from.
 */
UCLASS()
class PERIHELION_API UPerihelionPerformer : public UDataAsset
{
	GENERATED_BODY()

public:
	/**
	 * The body.
	 */
	UPROPERTY()
	TObjectPtr<USkeletalMesh> Mesh;

	/**
	 * The moves, one clip per `EPerihelionPerformerMove`, in its order.
	 */
	UPROPERTY()
	TArray<FPerihelionPerformerClip> Moves;

	/**
	 * The skeleton's blend profile that masks the hands' moves to the arms.
	 */
	UPROPERTY()
	FName ArmsMask;
};

/**
 * Where the performer stands and what their hands hold, from the booth's layout (`PropsLayout`), so the decks and the
 * hands on them read one sheet.
 */
namespace Perihelion::PerformerLayout
{
	/**
	 * Where the performer's feet stand, plan metres: on the booth's platform behind the console, a hand's breadth from
	 * the desk's edge (the design sheet's (0, 3.41, -3.215) at desk height).
	 */
	PERIHELION_API FVector Stand();

	/**
	 * The performer's root in the world: on their feet at `Stand`, facing the audience, at the body's own size.
	 */
	PERIHELION_API FTransform Root();

	/**
	 * The top of a player's jog wheel at its centre, plan metres, for a player of `PropsLayout::BoothPlayers`.
	 */
	PERIHELION_API FVector JogWheel(int32 Player);

	/**
	 * The jog wheel's radius, metres: where a hand nudges its rim.
	 */
	PERIHELION_API double JogRadius(int32 Player);

	/**
	 * The top of a channel fader's cap, plan metres, for a channel of the console from -2 (house left) to 2 (house
	 * right).
	 */
	PERIHELION_API FVector ChannelFader(int32 Channel);

	/**
	 * The top of the crossfader's cap, plan metres.
	 */
	PERIHELION_API FVector Crossfader();

	/**
	 * The player whose jog wheel the performer works: the inner one at the left hand, which is toward +x for someone
	 * facing the audience.
	 */
	inline constexpr int32 WorkedPlayer = 2;

	/**
	 * The channel fader the performer rides: the one beside the console's centre on the right hand's side, toward -x.
	 */
	inline constexpr int32 RiddenChannel = -1;
}

/**
 * Where the Generator writes the performer and the runtime finds it.
 */
namespace Perihelion::PerformerAssets
{
	/**
	 * The performer the stage plays, in the crowd's folder (`CrowdAssets::Path`).
	 */
	inline constexpr const TCHAR* Performer = TEXT("DA_Performer");
}
