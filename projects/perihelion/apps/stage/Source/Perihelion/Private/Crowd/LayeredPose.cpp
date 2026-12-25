#include "Crowd/LayeredPose.h"

#include "Animation/AnimCurveTypes.h"
#include "Animation/AnimSequence.h"
#include "Animation/AnimationPoseData.h"
#include "Animation/AttributesRuntime.h"
#include "Animation/BlendProfile.h"
#include "Animation/MirrorDataTable.h"
#include "Animation/Skeleton.h"
#include "AnimationRuntime.h"
#include "BonePose.h"
#include "Engine/SkeletalMesh.h"
#include "Misc/MemStack.h"

#include "Crowd/CrowdMotion.h"

namespace Perihelion
{
	namespace
	{
		/**
		 * Every bone of a mesh, as the bone container wants them listed.
		 */
		TArray<FBoneIndexType> AllBones(const USkeletalMesh& Mesh)
		{
			TArray<FBoneIndexType> Indices;

			for (int32 Bone = 0; Bone < Mesh.GetRefSkeleton().GetNum(); ++Bone)
			{
				Indices.Add(static_cast<FBoneIndexType>(Bone));
			}

			return Indices;
		}
	}

	FLayeredPose::FLayeredPose(TArray<FPoseClip> InClips, const UMirrorDataTable* const MirrorTable, const FName Mask, USkeletalMesh& Mesh) : Bones(AllBones(Mesh), UE::Anim::FCurveFilterSettings(), Mesh), Clips(MoveTemp(InClips))
	{
		for (const FPoseClip& Clip : Clips)
		{
			checkf(Clip.Sequence && Clip.LoopBeats > 0.0, TEXT("A layered pose of %s has a clip missing."), *Mesh.GetPathName());
		}

		if (MirrorTable)
		{
			bCanMirror = true;
			MirrorAxis = MirrorTable->MirrorAxis;
			MirrorTable->FillCompactPoseAndComponentRefRotations(Bones, MirrorBones, ReferenceRotations);
		}

		USkeleton* const Skeleton = Mesh.GetSkeleton();
		const UBlendProfile* const Profile = Skeleton ? Skeleton->GetBlendProfile(Mask) : nullptr;
		checkf(Profile && Profile->GetMode() == EBlendProfileMode::BlendMask, TEXT("The skeleton of %s has no blend mask %s."), *Mesh.GetPathName(), *Mask.ToString());
		MaskWeights.SetNumUninitialized(Bones.GetCompactPoseNumBones());

		for (int32 Bone = 0; Bone < MaskWeights.Num(); ++Bone)
		{
			MaskWeights[Bone] = FMath::Clamp(Profile->GetBoneBlendScale(Bones.GetSkeletonIndex(FCompactPoseBoneIndex(Bone))), 0.0f, 1.0f);
		}
	}

	void FLayeredPose::Evaluate(const TConstArrayView<FPoseLayer> Layers, const bool bIsMirrored, const TArrayView<FTransform> Local)
	{
		check(Local.Num() == Bones.GetCompactPoseNumBones() && !Layers.IsEmpty());
		check(!bIsMirrored || bCanMirror);

		// The poses live on the thread's memory stack until the mark goes, as in the engine's animation graph; the
		// curves and attributes a sample also writes are not read.
		const FMemMark Mark(FMemStack::Get());
		FCompactPose Laid;
		FCompactPose Sampled;
		FBlendedCurve Curves;
		UE::Anim::FStackAttributeContainer Attributes;
		Laid.SetBoneContainer(&Bones);
		Sampled.SetBoneContainer(&Bones);
		Curves.InitFrom(Bones);
		FAnimationPoseData IntoLaid(Laid, Curves, Attributes);
		FAnimationPoseData IntoSampled(Sampled, Curves, Attributes);

		Sample(Layers[0], bIsMirrored, IntoLaid);

		for (const FPoseLayer& Over : Layers.RightChop(1))
		{
			if (Over.Weight <= 0.0)
			{
				continue;
			}

			Sample(Over, bIsMirrored, IntoSampled);

			for (const FCompactPoseBoneIndex Bone : Laid.ForEachBoneIndex())
			{
				const float Weight = static_cast<float>(Over.Weight) * (Over.bIsMasked ? MaskWeights[Bone.GetInt()] : 1.0f);

				if (Weight > 0.0f)
				{
					Laid[Bone].BlendWith(Sampled[Bone], Weight);
				}
			}
		}

		// The GPU animation keeps the root at the mesh's reference pose.
		const FCompactPoseBoneIndex Root(0);
		Laid[Root] = Bones.GetRefPoseTransform(Root);

		for (const FCompactPoseBoneIndex Bone : Laid.ForEachBoneIndex())
		{
			Local[Bone.GetInt()] = Laid[Bone];
		}
	}

	void FLayeredPose::Sample(const FPoseLayer& Layer, const bool bIsMirrored, FAnimationPoseData& Into) const
	{
		const FPoseClip& Clip = Clips[Layer.Clip];
		Clip.Sequence->GetAnimationPose(Into, FAnimExtractContext(CrowdMotion::ClipSeconds(Layer.Beat, Clip.LoopBeats, Clip.Sequence->GetPlayLength()), false, {}, true));

		if (bIsMirrored)
		{
			FAnimationRuntime::MirrorPose(Into.GetPose(), MirrorAxis, MirrorBones, ReferenceRotations);
		}
	}
}
