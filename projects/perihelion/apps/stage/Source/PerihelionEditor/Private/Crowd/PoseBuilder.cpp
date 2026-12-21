#include "Crowd/PoseBuilder.h"

#include "TwoBoneIK.h"

namespace Perihelion
{
	FPoseBuilder::FPoseBuilder(const FReferenceSkeleton& InBones) : Bones(InBones), Local(InBones.GetRefBonePose())
	{
		Component.SetNum(Local.Num());
		Refresh();
	}

	void FPoseBuilder::Refresh()
	{
		for (int32 Bone = 0; Bone < Local.Num(); ++Bone)
		{
			const int32 Parent = Bones.GetParentIndex(Bone);
			Component[Bone] = Parent == INDEX_NONE ? Local[Bone] : Local[Bone] * Component[Parent];
		}
	}

	void FPoseBuilder::Turn(const int32 Bone, const FQuat& Delta)
	{
		SetComponentRotation(Bone, Delta * Component[Bone].GetRotation());
	}

	void FPoseBuilder::SetComponentRotation(const int32 Bone, const FQuat& Rotation)
	{
		const int32 Parent = Bones.GetParentIndex(Bone);
		const FQuat ParentRotation = Parent == INDEX_NONE ? FQuat::Identity : Component[Parent].GetRotation();
		Local[Bone].SetRotation((ParentRotation.Inverse() * Rotation).GetNormalized());
		Refresh();
	}

	void FPoseBuilder::Move(const int32 Bone, const FVector& Offset)
	{
		const int32 Parent = Bones.GetParentIndex(Bone);
		Local[Bone].AddToTranslation(Parent == INDEX_NONE ? Offset : Component[Parent].InverseTransformVectorNoScale(Offset));
		Refresh();
	}

	void FPoseBuilder::Reach(const int32 Root, const int32 Middle, const int32 End, const FVector& Target, const FVector& Pole)
	{
		const FVector Start = Where(Root);
		FVector Joint;
		FVector Reached;
		// NOLINTNEXTLINE(readability-suspicious-call-argument): the pole is the engine's joint target and the target its effector, in the engine's order.
		AnimationCore::SolveTwoBoneIK(Start, Where(Middle), Where(End), Pole, Target, Joint, Reached, false, 1.0, 1.0);

		Turn(Root, FQuat::FindBetweenNormals((Where(Middle) - Start).GetSafeNormal(), (Joint - Start).GetSafeNormal()));
		Turn(Middle, FQuat::FindBetweenNormals((Where(End) - Where(Middle)).GetSafeNormal(), (Reached - Joint).GetSafeNormal()));
	}

	FQuat Frame(const FVector& Along, const FVector& Normal)
	{
		const FVector X = Along.GetSafeNormal();
		const FVector Y = FVector::CrossProduct(Normal, X).GetSafeNormal();
		const FVector Z = FVector::CrossProduct(X, Y);

		return FMatrix(X, Y, Z, FVector::ZeroVector).ToQuat();
	}
}
