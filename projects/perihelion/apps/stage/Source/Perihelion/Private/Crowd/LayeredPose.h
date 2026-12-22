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
	 * A clip a layered pose plays, and how many beats it loops over.
	 */
	struct FPoseClip
	{
		const UAnimSequence* Sequence = nullptr;
		double LoopBeats = 1.0;
	};

	/**
	 * One layer of a layered pose: which clip, where in it (beats), how much of it shows over the layers below, and
	 * whether only the masked bones take it.
	 */
	struct FPoseLayer
	{
		int32 Clip = 0;
		double Beat = 0.0;
		double Weight = 0.0;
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
		 * The evaluator holds its pose's bone container by address.
		 */
		FLayeredPose(const FLayeredPose&) = delete;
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
		 * The clips.
		 */
		TArray<FPoseClip> Clips;

		/**
		 * The mirror table's axis, each bone's mirror partner and the bones' reference rotations in component space, as
		 * the engine's mirror node keeps them.
		 */
		bool bCanMirror = false;
		EAxis::Type MirrorAxis = EAxis::X;
		TCustomBoneIndexArray<FCompactPoseBoneIndex, FCompactPoseBoneIndex> MirrorBones;
		TCustomBoneIndexArray<FQuat, FCompactPoseBoneIndex> ReferenceRotations;

		/**
		 * How much of each bone a masked layer moves, 0 to 1.
		 */
		TArray<float> MaskWeights;
	};
}
