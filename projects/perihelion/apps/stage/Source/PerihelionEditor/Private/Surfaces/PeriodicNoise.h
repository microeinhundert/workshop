#pragma once

#include "CoreMinimal.h"

namespace Perihelion
{
	/**
	 * Smooth noise that repeats over the unit square, so a texture baked from it tiles without a seam: the engine's
	 * `FMath::PerlinNoise2D` does not repeat. Every value follows from the point, the period and the seed alone.
	 */
	namespace PeriodicNoise
	{
		/**
		 * Value noise from 0 to 1 at a point of the unit square, with `Period` cells along each side and a seed that
		 * picks an independent field.
		 */
		float Value(FVector2D Point, FIntPoint Period, uint32 Seed);

		/**
		 * Octaves of `Value`, each with twice the cells and half the weight of the last, normalised to 0 to 1.
		 */
		float Fractal(FVector2D Point, FIntPoint Period, int32 Octaves, uint32 Seed);

		/**
		 * A hash from 0 to 1 of a lattice cell and a seed: white noise.
		 */
		float Hash(FIntPoint Cell, uint32 Seed);

		/**
		 * The billows of a cloud's surface from 0 to 1 at a point of the unit square: round domes that meet in sharp
		 * creases, about one to a cell, with octaves of smaller domes on them, each with twice the cells and half the
		 * height of the last.
		 */
		float Billows(FVector2D Point, FIntPoint Period, int32 Octaves, uint32 Seed);
	}
}
