#pragma once

#include "CoreMinimal.h"

#include "Kernel/MaterialAssetWriter.h"

/** The expressions a particle's material reads that the stage's material graph (`FMaterialGraph`) does not create: the particle's own attributes, the depth fade and the procedural noise. */
namespace Perihelion::ParticleExpressions
{
	/** The particle's colour, linear: `TextureChannel::Rgb` its colour, `TextureChannel::Alpha` its alpha. */
	FMaterialValue Color(FMaterialGraph& Graph);

	/** The particle's centre in the world, centimetres, float3. */
	FMaterialValue Position(FMaterialGraph& Graph);

	/** The particle's radius, centimetres. */
	FMaterialValue Radius(FMaterialGraph& Graph);

	/** The sprite's size, centimetres, float2: across, and along its alignment (a velocity-aligned sprite's length). */
	FMaterialValue Size(FMaterialGraph& Graph);

	/** A random number from 0 to 1 that stays with the particle all its life. */
	FMaterialValue Random(FMaterialGraph& Graph);

	/** An opacity faded out where the surface behind is nearer than a distance, centimetres, so a sprite meets the deck softly. */
	FMaterialValue DepthFade(FMaterialGraph& Graph, FMaterialValue Opacity, float DistanceCentimetres);

	/** The engine's gradient noise from 0 to 1 at a point, centimetres, with features about `1 / Scale` centimetres across and octaves of finer detail. */
	FMaterialValue Noise(FMaterialGraph& Graph, FMaterialValue Point, float Scale, int32 Octaves);

	/** `dot(A, B)`. */
	FMaterialValue Dot(FMaterialGraph& Graph, FMaterialValue A, FMaterialValue B);
}
