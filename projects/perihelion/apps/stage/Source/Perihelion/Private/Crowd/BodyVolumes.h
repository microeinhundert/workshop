#pragma once

#include "CoreMinimal.h"

#if WITH_EDITOR

struct FReferenceSkeleton;
class USkeletalMesh;

/**
 * A body as a set of round bars along its bones, each as thick as the flesh and the cloth of the mesh round it: what a
 * pair of posed bodies is asked whether they pass through each other. Made from the mesh itself, so a sleeve, a belly
 * or a phone counts as it is drawn; of the hair, which gives way, only what no longer does, and of the lenses of
 * glasses nothing.
 */
namespace Perihelion
{
	/**
	 * What part of a body a bar stands for.
	 */
	enum class EBodyPart : uint8
	{
		/**
		 * The skull, the face and the neck.
		 */
		Head,

		/**
		 * The hips, the belly, the chest and the shoulders.
		 */
		Trunk,

		/**
		 * From the shoulder to the elbow.
		 */
		UpperArm,

		/**
		 * From the elbow to the wrist.
		 */
		Forearm,

		/**
		 * The palm and the fingers.
		 */
		Hand,

		/**
		 * The phone in the right hand.
		 */
		Phone,

		/**
		 * The thigh, the shin and the foot.
		 */
		Leg,

		/**
		 * The hair round the skull and what falls from it.
		 */
		Hair,
	};

	/**
	 * The parts of `EBodyPart`.
	 */
	inline constexpr int32 BodyPartCount = 8;

	/**
	 * One bar, in the frame of the bone it hangs from, centimetres: round at both ends, its thickness running evenly
	 * from one to the other.
	 */
	struct FBodyVolume
	{
		/**
		 * The bone that carries it, by its index in the mesh's skeleton.
		 */
		int32 Bone = 0;

		/**
		 * The part it stands for.
		 */
		EBodyPart Part = EBodyPart::Trunk;

		/**
		 * Which side of the body it is on: 0 the left, 1 the right, `INDEX_NONE` the middle.
		 */
		int32 Side = INDEX_NONE;

		/**
		 * Where it starts.
		 */
		FVector Start = FVector::ZeroVector;

		/**
		 * Where it ends.
		 */
		FVector End = FVector::ZeroVector;

		/**
		 * Half its thickness at the start.
		 */
		double StartRadius = 1.0;

		/**
		 * Half its thickness at the end.
		 */
		double EndRadius = 1.0;
	};

	/**
	 * A bar where a posed body has it, in Unreal's world, centimetres.
	 */
	struct FPosedVolume
	{
		/**
		 * Where it starts.
		 */
		FVector3f Start = FVector3f::ZeroVector;

		/**
		 * Where it ends.
		 */
		FVector3f End = FVector3f::ZeroVector;

		/**
		 * Half its thickness at the start.
		 */
		float StartRadius = 0.0f;

		/**
		 * Half its thickness at the end.
		 */
		float EndRadius = 0.0f;
	};

	/**
	 * Where two bars come nearest.
	 */
	struct FVolumeContact
	{
		/**
		 * How deep they lie in each other, centimetres; negative how far they stand apart.
		 */
		float Depth = 0.0f;

		/**
		 * The point between them.
		 */
		FVector3f Where = FVector3f::ZeroVector;

		/**
		 * The way the first has to go to come free, of unit length.
		 */
		FVector3f Away = FVector3f::ZeroVector;
	};

	namespace BodyVolumes
	{
		/**
		 * How deep hair gives way before it holds, centimetres: a hand laid on a head of hair sinks in about that far,
		 * and the strands lie aside.
		 */
		inline constexpr double HairGives = 4.0;

		/**
		 * The bars of a mesh of the crowd's cast. The mesh has to be of the cast's skeleton; one that lacks a bone the
		 * bars run along gives none but its hair's. The phone of who holds one is in it too.
		 */
		TArray<FBodyVolume> Of(const USkeletalMesh& Mesh, bool bHoldsPhone = false);

		/**
		 * The bars where a pose has them: the bones' transforms in the mesh's space, and where the mesh stands. A body
		 * scaled more across than up is as much thicker as it is broader.
		 */
		void Pose(TConstArrayView<FBodyVolume> Volumes, TConstArrayView<FTransform> Bones, const FTransform& Placement, TArrayView<FPosedVolume> Out);

		/**
		 * Where two bars come nearest.
		 */
		FVolumeContact Contact(const FPosedVolume& First, const FPosedVolume& Second);

		/**
		 * How far outside a bar a point lies; negative how far inside.
		 */
		double Distance(const FPosedVolume& Volume, const FVector3f& Point);
	}
}

#endif
