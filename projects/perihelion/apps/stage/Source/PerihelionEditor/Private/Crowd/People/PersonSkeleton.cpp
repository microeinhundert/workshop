#include "Crowd/People/PersonSkeleton.h"

#include "Crowd/People/BodyForm.h"
#include "Crowd/People/HeadForm.h"

namespace Perihelion::PersonSkeleton
{
	TArray<FTransform> ReferencePose(const FReferenceSkeleton& Bones)
	{
		TArray<FTransform> Pose;

		for (int32 Bone = 0; Bone < Bones.GetNum(); ++Bone)
		{
			const int32 Parent = Bones.GetParentIndex(Bone);
			Pose.Add(Parent == INDEX_NONE ? Bones.GetRefBonePose()[Bone] : Bones.GetRefBonePose()[Bone] * Pose[Parent]);
		}

		return Pose;
	}

	FReferenceSkeleton WithFace(const FReferenceSkeleton& Body)
	{
		FReferenceSkeleton Bones = Body;
		const int32 Head = Bones.FindBoneIndex(TEXT("head"));
		check(Head != INDEX_NONE);
		const FTransform HeadAt = ReferencePose(Body)[Head];
		BodyForm::FJoints Joints;
		Joints.Head = HeadAt.GetLocation();
		const FVector Origin = BodyForm::HeadOrigin(Joints);
		// The modifier finishes the skeleton as it goes.
		FReferenceSkeletonModifier Modifier(Bones, nullptr);

		/**
		 * Adds a bone on the head at a place of the head's frame, its axes the body's.
		 */
		const auto Add = [&](const TCHAR* const Name, const FVector& Place) {
			Modifier.Add(FMeshBoneInfo(FName(Name), Name, Head), FTransform(Origin + Place).GetRelativeTransform(HeadAt));
		};

		Add(Jaw, FVector(0.0, 0.4, -1.0));

		for (int32 Side = 0; Side < 2; ++Side)
		{
			const FVector Eye(Side == 0 ? HeadForm::EyeCentre.X : -HeadForm::EyeCentre.X, HeadForm::EyeCentre.Y, HeadForm::EyeCentre.Z);
			Add(Eyes[Side], Eye);
			Add(Lids[Side], Eye);
		}

		return Bones;
	}
}
