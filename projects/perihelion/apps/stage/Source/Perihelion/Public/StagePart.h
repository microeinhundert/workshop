#pragma once

#include "Components/SceneComponent.h"
#include "CoreMinimal.h"

#include "StagePart.generated.h"

namespace Perihelion
{
	struct FShowFrame;
}

/**
 * One part of the stage (the venue, the rig's light, the air, the crowd, the performer): a component the stage actor owns. The stage finds every concrete subclass of this class in the runtime
 * module and creates one of each as a default subobject named after its class, in the order of the class names, so a new part needs no shared list: a subclass is enough. Every part is attached
 * to the stage's root, which stands at the stage plan's origin.
 */
UCLASS(Abstract)
class PERIHELION_API UPerihelionStagePart : public USceneComponent
{
	GENERATED_BODY()

public:
	/**
	 * Builds the part from the Generator's assets: its child components, their meshes and their instances. The stage calls it from its construction (`OnConstruction`), which runs when the map's
	 * Generator spawns the stage and again whenever the editor reconstructs it, and the map saves what it built. So a call replaces whatever an earlier call built, and builds the same each time.
	 */
	virtual void Assemble() PURE_VIRTUAL(UPerihelionStagePart::Assemble, );

	/** Shows one frame of the show: moves, aims, colours and dims what the part built. A part that never changes ignores it. */
	virtual void ApplyFrame(const Perihelion::FShowFrame& Frame);
};
