#pragma once

#include "CoreMinimal.h"

#include "Props/PropsModel.h"

/** The effect devices on the stage, each modelled once around its own origin (the stage plan's axes, metres) and placed by `PropsLayout`. */
namespace Perihelion::DeviceMeshes
{
	/** A laser projector: a bevelled housing in a trunnion yoke, its aperture and its glass toward +z. */
	FPropsModel LaserProjector();

	/** A CO2 nozzle: a finned cylinder on a base, standing on the origin. */
	FPropsModel Co2Nozzle();

	/** A pyro jet: a flame-head box with vented cheeks, centred on the origin, its nozzle up. */
	FPropsModel PyroJet();
}
