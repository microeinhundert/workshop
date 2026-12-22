#pragma once

#include "Misc/Optional.h"

#include "StagePart.h"

#include "PropsPart.generated.h"

/**
 * The stage's hardware: the fixtures' mounts (base pads, clamps, the ladders' steel and masts), the front of the stage,
 * the booth set, the effect devices and the solo view's set, each a Nanite mesh of the props' Generator step placed by
 * `PropsLayout`, a repeated piece instanced. The clamps on the rails and flown battens hang from the carriers the stage
 * moves; the solo set shows only while the show is isolated, and the stage's props only while it is not.
 */
UCLASS()
class UPerihelionPropsPart : public UPerihelionStagePart
{
	GENERATED_BODY()

public:
	/**
	 * Reads `Show.bIsSolo`.
	 */
	virtual void ShowFrame(const Perihelion::FShowFrame& Frame) override;

	/**
	 * Adds the fixtures themselves at rest where the command line asks for them (`-PropsPreviewFixtures`), for a look
	 * at the props before the light's part poses them.
	 */
	virtual void BeginPlay() override;

protected:
	/**
	 * Places every prop, the solo set hidden.
	 */
	virtual void Build() override;

private:
	/**
	 * The stage's props, hidden while the show is isolated.
	 */
	UPROPERTY()
	TObjectPtr<USceneComponent> StageRoot;

	/**
	 * The solo view's set, shown only while the show is isolated.
	 */
	UPROPERTY()
	TObjectPtr<USceneComponent> SoloRoot;

	/**
	 * Whether the solo set showed at the last frame; none before the first frame.
	 */
	TOptional<bool> bIsSoloShown;
};
