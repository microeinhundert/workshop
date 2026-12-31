#pragma once

#include "CoreMinimal.h"

#include "ShowFrame.h"
#include "StagePart.h"

#include "LasersPart.generated.h"

class UInstancedStaticMeshComponent;
class UMaterialInstanceDynamic;

/**
 * The lasers' light: one instanced component of the beam's box, one instance for every stretch of light the projectors
 * draw (`LaserBeams::LinesOf`), each with its edges, its flux and its place in the reach texture as custom data for the
 * material that integrates it. The instances past those in use shrink to nothing (an instance has no visibility of its
 * own). A frame sets only what changed, in one batch, with the render state marked dirty once.
 */
UCLASS()
class UPerihelionLasersPart : public UPerihelionStagePart
{
	GENERATED_BODY()

public:
	/**
	 * Shows the stretches of the frame's light and asks for the
	 * rays of each, past the housing of the projector it leaves.
	 */
	void ShowLight(const Perihelion::FShowFrame& Frame, const UPerihelionFrameLight& Light, UPerihelionLightReach& Reach) override;

protected:
	/**
	 * Makes the instanced mesh, every instance hidden until a frame shows it.
	 */
	void Build() override;

private:
	/**
	 * Sets the instances of the stretches that changed and hides those no stretch uses any longer.
	 */
	void Show(const UPerihelionFrameLight& Light);

	/**
	 * The stretches of light; null where the Generator has not written the beam mesh.
	 */
	UPROPERTY()
	TObjectPtr<UInstancedStaticMeshComponent> Beams;

	/**
	 * The instances' transforms and custom data as last set, kept
	 * so a frame allocates nothing and sets only what changed.
	 */
	TArray<FTransform> InstanceTransforms;
	TArray<float> InstanceData;

	/**
	 * How many instances the last frame showed, from the first on.
	 */
	int32 ShownCount = 0;

	/**
	 * The beams' material, which reads how far their light gets; made with the first frame's rays.
	 */
	UPROPERTY(Transient)
	TObjectPtr<UMaterialInstanceDynamic> Material;
};
