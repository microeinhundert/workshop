#pragma once

#include "CoreMinimal.h"

#include "StagePart.h"

#include "ImagePart.generated.h"

class UPostProcessComponent;

/**
 * The image every view of the stage is rendered to: an unbound post-process setting of its own over the whole map,
 * ahead of any other. A manual exposure every View holds (`ImageExposure`), fixed so a blackout stays black and a
 * strobe does not pump the frame, strong bloom round every light, the engine's filmic tone curve, a vignette, a fine
 * grain, soft lens flares, and the frame rate the camera's shutter angle is taken at. A camera's lens is the camera's
 * own: this part sets nothing on a camera.
 */
UCLASS()
class UPerihelionImagePart : public UPerihelionStagePart
{
	GENERATED_BODY()

protected:
	/**
	 * Makes the post-process component that holds the image's settings, unbound, over the whole hall.
	 */
	virtual void Build() override;

private:
	/**
	 * The stage's image.
	 */
	UPROPERTY()
	TObjectPtr<UPostProcessComponent> Image;
};
