#pragma once

#include "CoreMinimal.h"

#include "LaserBeams.h"
#include "ShowFrame.h"
#include "StagePart.h"

#include "LasersPart.generated.h"

class UInstancedStaticMeshComponent;
class UMaterialInstanceDynamic;

namespace Perihelion::Motes
{
	class FMoteLights;
}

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
	 * Reads `Lasers` and `Cameras`.
	 */
	void ShowFrame(const Perihelion::FShowFrame& Frame) override;

	/**
	 * Asks for the rays of every stretch the last frame showed, past the housing of the projector it leaves.
	 */
	void ShowLight(const Perihelion::FShowFrame& Frame, UPerihelionLightReach& Reach) override;

	/**
	 * Shows or hides the lasers as the console says (`Perihelion.Lasers.Show`).
	 */
	void ApplySwitch();

	/**
	 * Lights the motes of a block of air with the stretches of light that cross it, as they were last shown.
	 */
	void LightMotes(Perihelion::Motes::FMoteLights& Crossing) const;

	/**
	 * The stretches of light the last frame showed, by their places
	 * in the reach texture; none while the lasers are hidden.
	 */
	TConstArrayView<Perihelion::LaserBeams::FBeamLine> LitLines() const;

protected:
	/**
	 * Makes the instanced mesh, every instance hidden until a frame shows it.
	 */
	void Build() override;

private:
	/**
	 * Room for every projector's most stretches of light.
	 */
	static constexpr int32 InstanceCount = Perihelion::LaserProjectorCount * Perihelion::LaserBeams::MaximumStretches;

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

	/**
	 * The frame's stretches of light, filled anew each frame.
	 */
	TArray<Perihelion::LaserBeams::FBeamLine> Lines;
};
