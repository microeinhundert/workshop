#pragma once

#include "BoneContainer.h"
#include "CoreMinimal.h"
#include "CustomBoneIndexArray.h"

struct FAnimationPoseData;
class UAnimSequence;
class UMirrorDataTable;
class USkeletalMesh;

namespace Perihelion
{
	/**
	 * A clip a layered pose plays.
	 */
	struct FPoseClip
	{
		/**
		 * The clip, which its owner keeps from the garbage collector; a pose refuses a null one.
		 */
		const UAnimSequence* Sequence = nullptr;

		/**
		 * How many beats it loops over, above 0.
		 */
		double LoopBeats = 1.0;
	};

	/**
	 * One layer of a layered pose.
	 */
	struct FPoseLayer
	{
		/**
		 * Which of the pose's clips it plays, by index.
		 */
		int32 Clip = 0;

		/**
		 * Where in the clip it is, beats.
		 */
		double Beat = 0.0;

		/**
		 * How much of it shows over the layers below, 0 to 1; at 0 its clip is not sampled. The first layer is laid
		 * whole whatever its weight.
		 */
		double Weight = 0.0;

		/**
		 * Whether only the masked bones take it.
		 */
		bool bIsMasked = false;
	};

	/**
	 * A skeleton's pose on the CPU, evaluated the way the engine's GPU animation of a crowd plays a track: each layer's
	 * clip sampled at its place (mirrored, left for right, where asked), the layers laid over the first in order by
	 * their weights, a masked layer only on the bones its blend profile names, the root at its reference pose. A crowd
	 * person drawn in full near the lens and the performer are posed by it.
	 *
	 * Built once per mesh: an evaluation samples one clip per layer that shows, into poses on the thread's memory stack
	 * (as the engine's animation graph evaluates), so it takes nothing from the heap.
	 */
	class FLayeredPose
	{
	public:
		/**
		 * The evaluator of a mesh's bones for its clips; the mirror table may be null where nothing mirrors, the mask
		 * is a blend profile of the mesh's skeleton in blend-mask mode.
		 */
		FLayeredPose(TArray<FPoseClip> InClips, const UMirrorDataTable* MirrorTable, FName Mask, USkeletalMesh& Mesh);

		/**
		 * No copy: the evaluator holds its pose's bone container by address.
		 */
		FLayeredPose(const FLayeredPose&) = delete;

		/**
		 * No copy, for the same reason.
		 */
		FLayeredPose& operator=(const FLayeredPose&) = delete;

		/**
		 * Evaluates layers, the first laid whole, into local bone transforms in the order of the mesh's reference
		 * skeleton.
		 */
		void Evaluate(TConstArrayView<FPoseLayer> Layers, bool bIsMirrored, TArrayView<FTransform> Local);

		/**
		 * The bones the pose has: the mesh's.
		 */
		int32 BoneCount() const
		{
			return Bones.GetCompactPoseNumBones();
		}

	private:
		/**
		 * Samples one layer's clip into a pose.
		 */
		void Sample(const FPoseLayer& Layer, bool bIsMirrored, FAnimationPoseData& Into) const;

		/**
		 * The bones evaluated: all of the mesh's.
		 */
		FBoneContainer Bones;

		/**
		 * The clips it was given, which a layer names by their place here.
		 */
		TArray<FPoseClip> Clips;

		/**
		 * Whether it was given a mirror table; without one nothing may be asked of it mirrored.
		 */
		bool bCanMirror = false;

		/**
		 * The axis the mirror table mirrors across.
		 */
		EAxis::Type MirrorAxis = EAxis::X;

		/**
		 * Each bone's mirror partner, as the engine's mirror node keeps them.
		 */
		TCustomBoneIndexArray<FCompactPoseBoneIndex, FCompactPoseBoneIndex> MirrorBones;

		/**
		 * The bones' reference rotations in component space, as the engine's mirror node keeps them.
		 */
		TCustomBoneIndexArray<FQuat, FCompactPoseBoneIndex> ReferenceRotations;

		/**
		 * How much of each bone a masked layer moves, 0 to 1.
		 */
		TArray<float> MaskWeights;
	};
}
