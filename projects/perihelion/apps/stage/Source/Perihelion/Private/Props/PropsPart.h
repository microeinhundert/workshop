#pragma once

#include "StagePart.h"

#include "PropsPart.generated.h"

/**
 * The stage's hardware: the fixtures' mounts (base pads, clamps, the ladders' steel and masts), the front of the stage,
 * the booth set and the effect devices, each a Nanite mesh of the props' Generator step placed by `PropsLayout`, a
 * repeated piece instanced. The clamps on the rails and flown battens hang from the carriers the stage moves.
 */
UCLASS()
class UPerihelionPropsPart : public UPerihelionStagePart
{
	GENERATED_BODY()

public:
	/**
	 * Adds the fixtures themselves at rest where the command line asks for them (`-PropsPreviewFixtures`), for a look
	 * at the props before the light's part poses them.
	 */
	virtual void BeginPlay() override;

protected:
	/**
	 * Places every prop.
	 */
	virtual void Build() override;
};
