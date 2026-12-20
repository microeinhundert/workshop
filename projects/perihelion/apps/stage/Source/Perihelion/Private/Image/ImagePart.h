#pragma once

#include "CoreMinimal.h"

#include "StagePart.h"

#include "ImagePart.generated.h"

class UPostProcessComponent;

/**
 * The image every view of the stage is rendered to: an unbound post-process setting of its own over the whole map, ahead of any other. A fixed exposure for a dark hall, strong bloom round every
 * light, the engine's filmic tone curve, a vignette, a fine grain and soft lens flares; the bloom drops by a quarter while the pyro burns, so the fireballs do not wash the frame out. A camera's lens
 * is the camera's own: this part sets nothing on a camera.
 */
UCLASS()
class UPerihelionImagePart : public UPerihelionStagePart
{
	GENERATED_BODY()

public:
	virtual void Assemble() override;

	/** Reads `Show.Effects.FlameLevel`. */
	virtual void ApplyFrame(const Perihelion::FShowFrame& Frame) override;

private:
	/** The stage's image. */
	UPROPERTY()
	TObjectPtr<UPostProcessComponent> Image;
};
