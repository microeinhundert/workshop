#pragma once

#include "CoreMinimal.h"

#include "LaserBeams.h"
#include "ShowFrame.h"
#include "StagePart.h"

#include "LasersPart.generated.h"

class UInstancedStaticMeshComponent;

/**
 * The lasers' beams: one instanced component of the beam's rod holding every beam of `FShowFrame::LaserBeams` (from its projector's aperture to where it meets the hall) and, after them, every
 * beam's landing spot, each with its flux, direction and kind as custom data for the beam's material. A dark beam's instances shrink to nothing (an instance has no visibility of its own). A frame
 * sets only what changed, in one batch, with the render state marked dirty once, and allocates nothing. Game thread per frame, measured with the show playing at 2560 x 1440
 * (`PerihelionParts/Lasers` of a CSV profile, 1,146 frames): 0.007 ms median, 0.009 ms at the 99th percentile.
 */
UCLASS()
class UPerihelionLasersPart : public UPerihelionStagePart
{
	GENERATED_BODY()

public:
	/** Reads `Lasers`, `LaserBeams`, `Show.Clock.Seconds` (the scanners' clock) and `Show.bIsSolo`. */
	virtual void ShowFrame(const Perihelion::FShowFrame& Frame) override;

protected:
	/** Makes the beams' instanced mesh, every instance hidden until a frame shows it. */
	virtual void Build() override;

private:
	/** The instances: the beams, then their landing spots. */
	static constexpr int32 InstanceCount = 2 * Perihelion::LaserBeamCount;

	/** The beams and their spots, in `FShowFrame::LaserBeams` order; null where the Generator has not written the beam mesh. */
	UPROPERTY()
	TObjectPtr<UInstancedStaticMeshComponent> Beams;

	/** The instances' transforms and custom data as last set, kept so a frame allocates nothing and sets only what changed. */
	TArray<FTransform> InstanceTransforms;
	TArray<float> InstanceData;

	/** The beams as the frame draws them, one per beam, filled anew each frame. */
	TArray<Perihelion::LaserBeams::FBeamLine> Lines;
};
