#include "Crowd/CrowdPose.h"

#include "Animation/AnimSequence.h"

#include "PerihelionCrowd.h"

namespace Perihelion
{
	namespace
	{
		/**
		 * The crowd's repertoire as the layered pose's clips, in `EPerihelionCrowdMotion`'s order.
		 */
		TArray<FPoseClip> ClipsOf(const UPerihelionCrowd& Crowd)
		{
			TArray<FPoseClip> Clips;

			for (int32 Motion = 0; Motion < PerihelionCrowdMotionCount; ++Motion)
			{
				const FPerihelionCrowdMotionClip& Clip = Crowd.Clip(static_cast<EPerihelionCrowdMotion>(Motion));
				Clips.Add({.Sequence = Clip.Clip, .LoopBeats = Clip.LoopBeats});
			}

			return Clips;
		}
	}

	FCrowdPose::FCrowdPose(const UPerihelionCrowd& Crowd, USkeletalMesh& Mesh) : Layered(ClipsOf(Crowd), Crowd.MirrorTable, Crowd.ArmsMask, Mesh)
	{
	}

	void FCrowdPose::Evaluate(const CrowdMotion::FTrackPose& Pose, const bool bIsMirrored, const TArrayView<FTransform> Local)
	{
		TStaticArray<FPoseLayer, CrowdAssets::LayerCount> Layers;

		for (int32 Layer = 0; Layer < CrowdAssets::LayerCount; ++Layer)
		{
			const CrowdMotion::FLayerPose& Of = Pose.Layers[Layer];
			Layers[Layer] = {.Clip = static_cast<int32>(Of.Motion), .Beat = Of.Beat, .Weight = Of.Weight, .bIsMasked = CrowdAssets::IsArmsLayer(static_cast<CrowdAssets::ELayer>(Layer))};
		}

		Layered.Evaluate(MakeArrayView(Layers.GetData(), Layers.Num()), bIsMirrored, Local);
	}
}
