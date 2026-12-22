#pragma once

#include "CoreMinimal.h"
#include "Engine/DataAsset.h"

#include "PerihelionCrowd.generated.h"

class UAnimSequence;
class UAnimSequenceTransformProviderData;
class UMirrorDataTable;
class USkeletalMesh;

/**
 * A motion of the crowd's repertoire: three whole-body motions the people stand in, and four arm layers over them.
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
	 * Arms layer: clapping on every beat at chest height.
	 */
	Clap,

	/**
	 * Arms layer: both arms thrown up and waving, free of the beat.
	 */
	Cheer,

	/**
	 * Arms layer: one hand holding a phone up to film the stage, the other arm down.
	 */
	PhoneUp,
};

/**
 * The motions of `EPerihelionCrowdMotion`.
 */
inline constexpr int32 PerihelionCrowdMotionCount = 7;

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
	 * How far the top's sleeves reach: 0 bare arms, 0.5 to the elbow, 1 to the wrist.
	 */
	SleeveLength,

	/**
	 * How far the bottom reaches: 0 above the knee, 1 to the ankle.
	 */
	LegLength,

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
