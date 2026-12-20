#pragma once

#include "CoreMinimal.h"

class UWorld;

/**
 * The probe scene's map, which stands at `/Game/Maps/Stage` until package G's map step replaces it: five spots, haze, a fixed exposure, the stage actor (which builds the venue and its props) and
 * the audience's view, so the toolchain from the Generator to a capture is proven end to end.
 */
namespace Perihelion::ProbeMap
{
	/** Places the probe scene in an empty map. */
	void Populate(UWorld& World);
}
