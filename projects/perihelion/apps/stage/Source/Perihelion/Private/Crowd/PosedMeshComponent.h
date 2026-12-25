#pragma once

#include "Components/PoseableMeshComponent.h"
#include "CoreMinimal.h"

#include "PosedMeshComponent.generated.h"

/**
 * A skeletal mesh posed from outside, as the stage shows its frames: a person near the lens drawn in full, or the
 * performer. It is posed only when the stage shows a frame, which a held moment does once, so the renderer would keep
 * the bones it had before that frame as the previous ones and motion blur would smear the person by the step to their
 * pose for as long as the moment is held. It therefore ticks once after each frame shown, late in the frame, and where
 * no new pose came it tells the renderer the pose stands still.
 */
UCLASS()
class UPerihelionPosedMeshComponent : public UPoseableMeshComponent
{
	GENERATED_BODY()

public:
	/**
	 * Sets the tick up to run after the stage has shown its frame, paused or not, and leaves it off until a pose is
	 * shown.
	 */
	UPerihelionPosedMeshComponent();

	/**
	 * Sends the pose written into `BoneSpaceTransforms` to the renderer, moving from the pose it showed before.
	 */
	void ShowPose();

protected:
	/**
	 * In the first frame that brings no new pose, tells the renderer the last one stands still and stops ticking until
	 * the next.
	 */
	void TickComponent(float DeltaTime, ELevelTick TickType, FActorComponentTickFunction* ThisTickFunction) override;

private:
	/**
	 * The engine frame the last pose was shown in.
	 */
	uint64 ShownFrame = 0;
};
