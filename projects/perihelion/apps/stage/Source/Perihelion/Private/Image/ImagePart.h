#pragma once

#include "CoreMinimal.h"

#include "StagePart.h"

#include "ImagePart.generated.h"

class UPostProcessComponent;

/**
 * The image every view of the stage is rendered to: an unbound post-process setting of its own over the whole map,
 * ahead of any other, and one for all the Views. An exposure set by the camera and never by what the frame meters, so a
 * blackout stays black and a strobe does not pump the frame, strong bloom round every light, the engine's filmic tone
 * curve, a vignette, soft lens flares, and the frame rate the camera's shutter angle is taken at. A camera's lens, its
 * exposure (`ViewExposure`) and its noise (`SensorNoise`) are the camera's own: this part sets nothing on a camera.
 */
UCLASS()
class UPerihelionImagePart : public UPerihelionStagePart
{
	GENERATED_BODY()

public:
	/**
	 * Holds the lens flares back while the opening's hit falls (`Opening::FlaresAt`),
	 * and the bloom and the flares while the name stands (`Opening::GlareAt`).
	 */
	void ShowFrame(const Perihelion::FShowFrame& Frame) override;

protected:
	/**
	 * Makes the post-process component that holds the image's settings, unbound, over the whole hall.
	 */
	void Build() override;

private:
	/**
	 * The stage's image.
	 */
	UPROPERTY()
	TObjectPtr<UPostProcessComponent> Image;
};
