#pragma once

#include "CoreMinimal.h"

#include "Light/LightStops.h"
#include "LightReach.h"

#if WITH_EDITOR

/**
 * Sets the reaches the graphics card traced beside those the stage's own triangles give (`FLightStops`), ray by ray.
 * The two know the stage from different copies of its meshes, so a ray may end a little apart in them, and one that
 * grazes an edge may pass it in one and end on it in the other. What neither explains is a piece the one has and the
 * other has not, or a ray that starts or stands elsewhere: that is what the check is for.
 */
namespace Perihelion::LightReachCheck
{
	/**
	 * How far apart the two may end and still have met one surface, metres. Each copy of a mesh lies within 3 mm of it
	 * (`RayTracingError` of the Generator's meshes), so the two lie within 6 mm of each other, which a ray that meets a
	 * face at 3.5 degrees or more sees as 10 cm at most.
	 */
	inline constexpr double Tolerance = 0.1;

	/**
	 * How far beside a ray an edge may lie that it grazes, metres: the 6 mm the two copies may lie from each other, and
	 * what the graphics card measures wrong on triangles tens of metres long and centimetres wide. A member that one
	 * copy lacks altogether so shows only where it is wider than twice that, 4 cm; a thinner one counts as grazed.
	 */
	inline constexpr double GrazeMetres = 0.02;

	/**
	 * What a comparison found.
	 */
	struct FFindings
	{
		/**
		 * How many rays were compared.
		 */
		int32 Rays = 0;

		/**
		 * How many ended in the same place, within the tolerance.
		 */
		int32 Same = 0;

		/**
		 * How many ended apart at an edge they graze: one the graphics card has them meet and the triangles pass by a
		 * hair, or the other way about.
		 */
		int32 Grazing = 0;

		/**
		 * How many ended apart with nothing to explain it.
		 */
		int32 Apart = 0;

		/**
		 * The first of those, in words.
		 */
		TArray<FString> Named;

		/**
		 * The findings in one line.
		 */
		FString Line(const FString& Title) const;
	};

	/**
	 * Compares every ray the lights asked for with its texel, centimetres, row by row
	 * (`UPerihelionLightReach::ReadNext`).
	 */
	FFindings Compare(TConstArrayView<FLightRays> Lights, TConstArrayView<float> Reaches, const FLightStops& Stops);
}

#endif
