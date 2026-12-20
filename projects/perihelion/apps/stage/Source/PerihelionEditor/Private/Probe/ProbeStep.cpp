#include "Engine/World.h"

#include "Kernel/GeneratorContext.h"
#include "Kernel/GeneratorStep.h"
#include "Probe/ProbeMap.h"
#include "StageAssets.h"

// The probe scene: five spots in haze over the stage actor, which builds the venue and its props, proving the Generator, Nanite and the capture end to end until the stage's own map replaces it.
PERIHELION_GENERATOR_STEP(Probe, Perihelion::StepOrder::Map)
{
	Perihelion::ProbeMap::Populate(Context.NewMap(Perihelion::StageAssets::MapPath));

	return MakeValue();
}
