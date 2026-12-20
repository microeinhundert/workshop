#pragma once

#include "CoreMinimal.h"

namespace Perihelion
{
	/** How a surface of the stage looks: the parameters an instance of the Generator's surface material sets. */
	struct FSurfaceLook
	{
		/** The colour the surface reflects, linear. */
		FLinearColor BaseColor = FLinearColor::Black;

		/** The light the surface gives off, linear, in the units of the scene's exposure. */
		FLinearColor Emissive = FLinearColor::Black;

		/** 0 for a dielectric, 1 for a metal. */
		float Metallic = 0.0f;

		/** 0 for a mirror, 1 for a fully rough surface. */
		float Roughness = 0.5f;
	};
}
