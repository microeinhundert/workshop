#pragma once

#include "CoreMinimal.h"

/**
 * Three floats that belong together in the custom data of an instance: a place, a direction or a colour.
 */
namespace Perihelion::CustomData
{
	/**
	 * Writes three from a place in the data on.
	 */
	inline void Write(const TArrayView<float> Data, const int32 First, const FVector3f& Three)
	{
		Data[First] = Three.X;
		Data[First + 1] = Three.Y;
		Data[First + 2] = Three.Z;
	}

	/**
	 * The three from a place in the data on.
	 */
	inline FVector3f Read(const TConstArrayView<float> Data, const int32 First)
	{
		return FVector3f(Data[First], Data[First + 1], Data[First + 2]);
	}
}
