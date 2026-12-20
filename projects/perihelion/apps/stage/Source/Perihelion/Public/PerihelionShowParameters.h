#pragma once

#include "CoreMinimal.h"
#include "Subsystems/WorldSubsystem.h"

#include "ShowFrame.h"

#include "PerihelionShowParameters.generated.h"

class UMaterialParameterCollectionInstance;
class UPrimitiveComponent;

/**
 * The show's parameters as the world's materials read them, written frame by frame: holds the world's instance of the show's parameter collection and the screens that light the hall, found
 * once at the first push, so a frame's write looks nothing up and allocates nothing. The stage actor pushes each frame's state; the desk sets the wall's level.
 */
UCLASS()
class PERIHELION_API UPerihelionShowParameters final : public UWorldSubsystem
{
	GENERATED_BODY()

public:
	/**
	 * Writes a frame's show state into the collection, every field but the desk's, and, when the show's time moved, has Lumen capture the screens' light again so the hall sees the frame's content
	 * (`r.Perihelion.Screens.LumenRecapture`). Fails, returning false, where the Generator has not written the collection; the first failure is logged as an error.
	 */
	bool Push(const Perihelion::FShowState& State);

	/** Sets the LED wall's master level, 0 to 1 of its panels' rated white (`ShowParameters::WallLevel`), as the desk does; the collection starts at `ShowParameters::WallLevelIndoors`. */
	void SetWallLevel(float Level);

protected:
	virtual bool DoesSupportWorldType(EWorldType::Type WorldType) const override;

private:
	/** Finds the collection's instance and the screens once, at the first push, when every actor has begun play and built its parts; logs what is missing. */
	void Resolve(UWorld& World);

	/** The world's instance of the show's parameter collection, null where the Generator has not written it. */
	UPROPERTY(Transient)
	TObjectPtr<UMaterialParameterCollectionInstance> Collection;

	/** The components whose emission lights the hall (`bEmissiveLightSource`): the screens and the edge lights. */
	UPROPERTY(Transient)
	TArray<TObjectPtr<UPrimitiveComponent>> LightSources;

	/** The show time of the last frame pushed, which tells a frame that moved the show from one that held it. */
	double LastTime = -1.0;

	/** Whether the collection and the screens have been looked for. */
	bool bHasResolved = false;
};
