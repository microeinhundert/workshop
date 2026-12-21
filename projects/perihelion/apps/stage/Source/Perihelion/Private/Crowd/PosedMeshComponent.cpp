#include "Crowd/PosedMeshComponent.h"

UPerihelionPosedMeshComponent::UPerihelionPosedMeshComponent()
{
	PrimaryComponentTick.bCanEverTick = true;
	PrimaryComponentTick.bStartWithTickEnabled = false;
	PrimaryComponentTick.bTickEvenWhenPaused = true;
	// After the stage has shown the frame, so a pose shown this frame is seen as new.
	PrimaryComponentTick.TickGroup = TG_PostUpdateWork;
}

void UPerihelionPosedMeshComponent::ShowPose()
{
	RefreshBoneTransforms();
	ShownFrame = GFrameCounter;
	SetComponentTickEnabled(true);
}

void UPerihelionPosedMeshComponent::TickComponent(const float /*DeltaTime*/, const ELevelTick /*TickType*/, FActorComponentTickFunction* const /*ThisTickFunction*/)
{
	// Not the skinned mesh's own tick: the pose comes only from `ShowPose`.
	if (GFrameCounter != ShownFrame)
	{
		ClearMotionVector();
		SetComponentTickEnabled(false);
	}
}
