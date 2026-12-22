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
	 * How far apart the two may end and still have met one surface, metres. The triangles are the engine's simplified
	 * copy of a mesh (its Nanite fallback at the engine's own error), which lies 1.8 cm behind the face of the hall's
	 * side wall, where the ray-traced copy lies on it (`RayTracingError` of the Generator's meshes); seen at a slant,
	 * that grows.
	 */
	inline constexpr double Tolerance = 0.1;

	/**
	 * How far beside a ray an edge may lie that it grazes, metres: what the simplified copy may take off an edge. The
	 * rays over a head's beam stand farther apart than that, and there it is half the way to the next one: its shaft
	 * reads each of them for all of that way.
	 */
	inline constexpr double GrazeMetres = 0.02;

	/**
	 * How far a small part may stand off the simplified copy's faces, metres: a handrail, a balcony's strip, a cable on
	 * the deck. A ray that ends on one ends that near a face of the copy.
	 */
	inline constexpr double DetailMetres = 0.06;

	/**
	 * The share of the heads' rays that may end apart: they sweep the whole stage, stairs, rails and all, tens of
	 * thousands of them in a frame, and the simplified copy leaves out what is only a few centimetres thick. One in 600
	 * is the most seen where nothing is wrong; a head or a screen that is missing takes several times that.
	 */
	inline constexpr double HeadsApartShare = 0.003;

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
		 * How many ended in the same place, within the tolerance, on a posed body (`FLightStops::IsOnBody`) or on a
		 * small part of a face the copy has there (`DetailMetres`).
		 */
		int32 Same = 0;

		/**
		 * How many ended apart where a ray right beside them ends where the graphics card's did: they graze an edge.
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
		 * How many of the rays were the moving heads'.
		 */
		int32 HeadRays = 0;

		/**
		 * How many of those ended apart.
		 */
		int32 HeadsApart = 0;

		/**
		 * Whether the graphics card has another stage than the triangles: a laser's ray ended apart, or more of the
		 * heads' than `HeadsApartShare`.
		 */
		bool IsWrong() const;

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
