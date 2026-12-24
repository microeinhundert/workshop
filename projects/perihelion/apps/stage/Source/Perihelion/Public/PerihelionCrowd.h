#pragma once

#include "CoreMinimal.h"
#include "Engine/DataAsset.h"

#include "PerihelionCrowd.generated.h"

class UAnimSequence;
class UAnimSequenceTransformProviderData;
class UMirrorDataTable;
class USkeletalMesh;

/**
 * A motion of the crowd's repertoire: five whole-body motions the people stand in, two of them at the
 * barrier, and seventeen arm layers over them, each kept close to the body, as in a press of people, but for the cheer,
 * which takes room.
 */
UENUM(BlueprintType)
enum class EPerihelionCrowdMotion : uint8
{
	/**
	 * Standing, listening: the weight shifts from foot to foot over two bars and the head nods a little on the beat.
	 */
	IdleSway,

	/**
	 * Knees giving on every beat, shoulders and head with them.
	 */
	Bounce,

	/**
	 * Jumping on every beat, both feet off the floor.
	 */
	Jump,

	/**
	 * Arms layer: both hands high, pumping on the beat.
	 */
	HandsUp,

	/**
	 * Arms layer: one fist punched into the air on the beat, the other hand before the chest.
	 */
	FistUp,

	/**
	 * Arms layer: clapping on every beat before the chin.
	 */
	Clap,

	/**
	 * Arms layer: clapping on every beat over the head.
	 */
	ClapHigh,

	/**
	 * Arms layer: both arms thrown up wide and waving, free of the beat.
	 */
	Cheer,

	/**
	 * Arms layer: one hand holding a phone up before the face to film the stage, the other arm down.
	 */
	PhoneUp,

	/**
	 * Arms layer: one hand holding a phone up over the heads before it, the other arm down.
	 */
	PhoneHigh,

	/**
	 * Arms layer: both hands brought up from before the chest, close by the face, to over the head, and down again the
	 * same way: how arms get from one to the other in a press of people.
	 */
	RaiseBoth,

	/**
	 * Arms layer: the same with one hand, the other staying before the chest.
	 */
	RaiseOne,

	/**
	 * Arms layer: the hand that holds the phone brought up from beside the hip to over the head, the other arm down.
	 */
	RaisePhone,

	/**
	 * Arms layer: the same as far as before the face.
	 */
	LiftPhone,

	/**
	 * Standing at the barrier before the stage, both hands on its rail: the weight shifts from foot to foot.
	 */
	HoldRail,

	/**
	 * The same with the knees giving on every beat, the hands staying where they are.
	 */
	BounceAtRail,

	/**
	 * Arms layer: both hands brought up from the rail, close by the face, to over the head, and down again.
	 */
	RaiseFromRail,

	/**
	 * Arms layer: one open hand high, reaching for the stage on the beat, the other before the chest.
	 */
	HandUp,

	/**
	 * Arms layer: one arm up toward the stage, its index finger out, jabbing on the beat, the other hand before the
	 * chest.
	 */
	PointUp,

	/**
	 * Arms layer: both fists high, punching in turn.
	 */
	FistsUp,

	/**
	 * Arms layer: both hands loosely up by the brow, the elbows bent, swaying over a bar.
	 */
	HandsLoose,

	/**
	 * Arms layer: both hands brought up from beside the hips, close across the belly, to before the chest, and down
	 * again the same way: how arms get from hanging to a bounce.
	 */
	TakeUpHands,
};

/**
 * The motions of `EPerihelionCrowdMotion`.
 */
inline constexpr int32 PerihelionCrowdMotionCount = 22;

/**
 * What a person's look is made of, one float each of the per-instance custom data a crowd mesh reads: the cast says
 * which of them its materials read and in which order (`FPerihelionCrowdBody`), the layout gives every person a value
 * for each.
 */
UENUM(BlueprintType)
enum class EPerihelionCrowdLook : uint8
{
	/**
	 * The red of the skin's albedo, linear.
	 */
	SkinRed,

	/**
	 * The green of the skin's albedo, linear.
	 */
	SkinGreen,

	/**
	 * The blue of the skin's albedo, linear.
	 */
	SkinBlue,

	/**
	 * The red of the hair's albedo, linear.
	 */
	HairRed,

	/**
	 * The green of the hair's albedo, linear.
	 */
	HairGreen,

	/**
	 * The blue of the hair's albedo, linear.
	 */
	HairBlue,

	/**
	 * The red of the top's albedo, linear.
	 */
	TopRed,

	/**
	 * The green of the top's albedo, linear.
	 */
	TopGreen,

	/**
	 * The blue of the top's albedo, linear.
	 */
	TopBlue,

	/**
	 * The red of the trousers' or skirt's albedo, linear.
	 */
	BottomRed,

	/**
	 * The green of the trousers' or skirt's albedo, linear.
	 */
	BottomGreen,

	/**
	 * The blue of the trousers' or skirt's albedo, linear.
	 */
	BottomBlue,

	/**
	 * How bright a held phone's screen is, 0 (dark) to 1 (its full luminance).
	 */
	ScreenLevel,
};

/**
 * The look values of `EPerihelionCrowdLook`.
 */
inline constexpr int32 PerihelionCrowdLookCount = static_cast<int32>(EPerihelionCrowdLook::ScreenLevel) + 1;

/**
 * One body of the cast: the meshes one person of it is drawn with, at a distance and near the lens, and what its
 * materials read per person.
 */
USTRUCT()
struct FPerihelionCrowdBody
{
	GENERATED_BODY()

	/**
	 * The body as the crowd draws it: a Nanite skinned mesh built for instancing, empty-handed.
	 */
	UPROPERTY()
	TObjectPtr<USkeletalMesh> Mesh;

	/**
	 * The same body with a phone in its right hand.
	 */
	UPROPERTY()
	TObjectPtr<USkeletalMesh> PhoneMesh;

	/**
	 * The GPU animation of `Mesh`: the repertoire's clips on the arm layer's mask.
	 */
	UPROPERTY()
	TObjectPtr<UAnimSequenceTransformProviderData> Animation;

	/**
	 * The GPU animation of `PhoneMesh`.
	 */
	UPROPERTY()
	TObjectPtr<UAnimSequenceTransformProviderData> PhoneAnimation;

	/**
	 * The body in full detail, as a skeletal actor near the lens draws it, empty-handed.
	 */
	UPROPERTY()
	TObjectPtr<USkeletalMesh> ActorMesh;

	/**
	 * The full-detail body with a phone in its right hand.
	 */
	UPROPERTY()
	TObjectPtr<USkeletalMesh> ActorPhoneMesh;

	/**
	 * The body's standing height at a scale of 1, metres: the layout scales it to each person's height.
	 */
	UPROPERTY()
	float HeightMetres = 1.75f;

	/**
	 * How tall the people of this body are on average, metres.
	 */
	UPROPERTY()
	float TypicalHeightMetres = 1.75f;

	/**
	 * The look values the body's materials read as per-instance custom data, in the order of their indices.
	 */
	UPROPERTY()
	TArray<EPerihelionCrowdLook> LookLayout;
};

/**
 * One motion of the repertoire: its clip and how it sits on the beat.
 */
USTRUCT()
struct FPerihelionCrowdMotionClip
{
	GENERATED_BODY()

	/**
	 * Which motion it is.
	 */
	UPROPERTY()
	EPerihelionCrowdMotion Motion = EPerihelionCrowdMotion::IdleSway;

	/**
	 * The clip, recorded at the score's tempo on the cast's skeleton.
	 */
	UPROPERTY()
	TObjectPtr<UAnimSequence> Clip;

	/**
	 * The beats the clip's loop spans.
	 */
	UPROPERTY()
	float LoopBeats = 4.0f;

	/**
	 * Where the loop starts in the clip, seconds; the clip's first downbeat.
	 */
	UPROPERTY()
	float LoopStartSeconds = 0.0f;

	/**
	 * Whether it moves only the arms, as a layer over a whole-body motion.
	 */
	UPROPERTY()
	bool bIsArmsOnly = false;
};

/**
 * Where one person of the audience stands and what moves them, once nobody passes through anybody.
 */
USTRUCT()
struct FPerihelionCrowdPlace
{
	GENERATED_BODY()

	/**
	 * Across the floor, metres in the stage plan's frame.
	 */
	UPROPERTY()
	float X = 0.0f;

	/**
	 * Along the floor, metres.
	 */
	UPROPERTY()
	float Z = 0.0f;

	/**
	 * Which way they face, degrees about the plan's up axis, 0 at the stage.
	 */
	UPROPERTY()
	float Facing = 0.0f;

	/**
	 * The track they play on.
	 */
	UPROPERTY()
	int32 Track = 0;

	/**
	 * How tall they are, metres, and how broad against their body's mesh: the layout's draw, but for who holds the
	 * rail, which their hands have to meet.
	 */
	UPROPERTY()
	float Height = 1.75f;

	/**
	 * How broad they are, a scale across the shoulders.
	 */
	UPROPERTY()
	float Build = 1.0f;
};

/**
 * The crowd as the stage plays it: the cast's bodies, built for instancing and GPU animation, and the repertoire of
 * motions. The Generator's `Crowd` step writes it from a cast and a repertoire (`CrowdCast` in the editor module), so
 * the runtime never sees where the people came from.
 */
UCLASS()
class PERIHELION_API UPerihelionCrowd : public UDataAsset
{
	GENERATED_BODY()

public:
	/**
	 * The cast's bodies, which share one skeleton.
	 */
	UPROPERTY()
	TArray<FPerihelionCrowdBody> Bodies;

	/**
	 * The repertoire, one clip per `EPerihelionCrowdMotion`, in its order.
	 */
	UPROPERTY()
	TArray<FPerihelionCrowdMotionClip> Motions;

	/**
	 * The left-right pairs of the skeleton's bones, which mirror a motion.
	 */
	UPROPERTY()
	TObjectPtr<UMirrorDataTable> MirrorTable;

	/**
	 * The skeleton's blend profile that masks the arm layer to the arms.
	 */
	UPROPERTY()
	FName ArmsMask;

	/**
	 * Where the audience stands, one place per person in the order the layout lays them: worked out once from the
	 * bodies and the repertoire (`Perihelion::CrowdSettlement`), which is why it is saved beside them.
	 */
	UPROPERTY()
	TArray<FPerihelionCrowdPlace> Places;

	/**
	 * A motion's entry of the repertoire, which has to hold every motion in its enumerator's place.
	 */
	const FPerihelionCrowdMotionClip& Clip(EPerihelionCrowdMotion Motion) const;
};

/**
 * Where the Generator writes the crowd and the runtime finds it.
 */
namespace Perihelion::CrowdAssets
{
	/**
	 * The package of a crowd asset, `/Game/Generated/Crowd/<Name>`.
	 */
	PERIHELION_API FString Path(FStringView Name);

	/**
	 * The crowd the stage plays.
	 */
	inline constexpr const TCHAR* Crowd = TEXT("DA_Crowd");

	/**
	 * How tall the people who hold the barrier's rail stand against their body's mesh: their hands meet one rail, so
	 * they are of one height.
	 */
	inline constexpr double RailScale = 0.98;

	/**
	 * How far before the middle of their feet the rail runs, centimetres of their body's mesh.
	 */
	inline constexpr double RailAhead = 30.0 / RailScale;

	/**
	 * How high the rail's middle lies, centimetres of their body's mesh.
	 */
	inline constexpr double RailHeight = 112.7 / RailScale;

	/**
	 * Half its thickness, centimetres of their body's mesh.
	 */
	inline constexpr double RailRadius = 2.8 / RailScale;

	/**
	 * A phone, centimetres: how long it is, how wide and how thick.
	 */
	inline const FVector PhoneSize(15.0, 7.2, 0.8);

	/**
	 * Where a phone lies in the right hand: its middle, x along the fingers, y across them and z out of the palm, where
	 * its screen looks. Its back lies on the roots of the fingers, its lower end past the ball of the thumb. Given
	 * where the wrist and the knuckles of the middle, the index and the little finger are in the reference pose.
	 */
	inline FTransform PhoneInHand(const FVector& Wrist, const FVector& Middle, const FVector& Index, const FVector& Little)
	{
		const FVector Fingers = (Middle - Wrist).GetSafeNormal();
		// The palm is the side the fingers close toward, which hangs lowest.
		const FVector Off = FVector::CrossProduct(Fingers, (Index - Little).GetSafeNormal()).GetSafeNormal();
		const FVector Palm = Off.Z > 0.0 ? -Off : Off;

		const FVector Across = FVector::CrossProduct(Palm, Fingers);

		return FTransform(FMatrix(Fingers, Across, Palm, Wrist + 14.0 * Fingers - 0.6 * Across + (2.6 + 0.5 * PhoneSize.Z) * Palm));
	}

	/**
	 * The layers a track of the GPU animation plays, bottom to top, each overriding the ones below by its weight, the
	 * arm layers masked to the arms (`UPerihelionCrowd::ArmsMask`). Every weight is set per track from the show's time,
	 * so a pose is a pure function of it.
	 */
	enum class ELayer : uint8
	{
		/**
		 * The whole-body motion.
		 */
		Body,

		/**
		 * The whole-body motion the track is changing from, fading out.
		 */
		PreviousBody,

		/**
		 * The arm motion the track is changing from.
		 */
		FadingArms,

		/**
		 * The arm motion.
		 */
		Arms,
	};

	/**
	 * The layers of `ELayer`.
	 */
	inline constexpr int32 LayerCount = static_cast<int32>(ELayer::Arms) + 1;

	/**
	 * Whether a layer is masked to the arms.
	 */
	constexpr bool IsArmsLayer(const ELayer Layer)
	{
		return Layer == ELayer::FadingArms || Layer == ELayer::Arms;
	}

	/**
	 * The index of a motion's clip among the GPU animation's sequences: the repertoire in `EPerihelionCrowdMotion`'s
	 * order, then all of it again mirrored, left for right.
	 */
	constexpr int32 SequenceOf(const EPerihelionCrowdMotion Motion, const bool bIsMirrored)
	{
		return static_cast<int32>(Motion) + (bIsMirrored ? PerihelionCrowdMotionCount : 0);
	}
}
