#pragma once

#include "CoreMinimal.h"

#include "StagePart.h"

#include "ImagePart.generated.h"

class UPostProcessComponent;

/**
 * The image every view of the stage is rendered to: an unbound post-process setting of its own over the whole map,
 * ahead of any other. A manual exposure every View holds (`ImageExposure`), fixed so a blackout stays black and a
 * strobe does not pump the frame, strong bloom round every light, the engine's filmic tone curve, a vignette, a fine
 * grain and soft lens flares; the bloom drops by a quarter while the pyro burns, so the fireballs do not wash the frame
 * out. A camera's lens is the camera's own: this part sets nothing on a camera.
 */
UCLASS()
class UPerihelionImagePart : public UPerihelionStagePart
{
	GENERATED_BODY()

public:
	/**
	 * Takes a quarter of the bloom away at the fireballs' height (`Show.Effects.FlameLevel`) and gives it back as they
	 * die.
	 */
	virtual void ShowFrame(const Perihelion::FShowFrame& Frame) override;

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
