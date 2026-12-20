#pragma once

#include "Containers/StaticArray.h"
#include "Math/Transform.h"
#include "Misc/Optional.h"

#include "ShowFrame.h"
#include "StagePart.h"
#include "VenueLayout.h"

#include "VenuePart.generated.h"

class UInstancedStaticMeshComponent;
class UStaticMeshComponent;

/**
 * The venue: the hall, its roof and its rig's structure, placed from the design sheet (`VenueLayout`). Everything stands still but the trusses, frames and screens of the seven rails and the 20
 * flown battens, which hang from the carriers the stage moves, the hoist cables, which follow the carriers from their pins to their anchors, and the wing baffles, which show only while the show
 * flies them in.
 */
UCLASS()
class UPerihelionVenuePart : public UPerihelionStagePart
{
	GENERATED_BODY()

public:
	/** Reads `Rails`, `Flown`, `Show.bAreBafflesFlownIn` and `Show.bIsSolo`; moves the cables only when a carrier moved. */
	virtual void ShowFrame(const Perihelion::FShowFrame& Frame) override;

protected:
	/** Places the hall's pieces, the carriers' trusses, frames and screens on their carriers, the cables at rest and the baffles hidden. */
	virtual void Build() override;

private:
	/** The hoist cables, one instance per hoist in `VenueLayout::Hoists()` order. */
	UPROPERTY()
	TObjectPtr<UInstancedStaticMeshComponent> Cables;

	/** The wing baffles. */
	UPROPERTY()
	TObjectPtr<UStaticMeshComponent> Baffles;

	/** The cables' transforms, a buffer of the design's fixed size, so showing a frame allocates nothing and needs nothing a build made. */
	TStaticArray<FTransform, Perihelion::VenueLayout::HoistCount> CableTransforms;

	/** The rails' and flown battens' states the cables last showed. */
	TStaticArray<Perihelion::FTrussState, Perihelion::RailCount> RailsShown;
	TStaticArray<Perihelion::FTrussState, Perihelion::FlownBattenCount> FlownShown;

	/** Whether the cables have shown a frame since the part was built or loaded. */
	bool bHasShownCables = false;

	/** Whether the solo view was shown at the last frame, so a frame changes the venue's visibility only when the show does; none before the first frame. */
	TOptional<bool> bIsSoloShown;

	/** Whether the baffles showed at the last frame; none before the first frame and after a change of the solo view. */
	TOptional<bool> bAreBafflesShown;
};
