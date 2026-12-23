#pragma once

#include "Containers/StaticArray.h"
#include "CoreMinimal.h"

#if WITH_EDITOR

class UPerihelionCrowd;

namespace Perihelion::CrowdContacts
{
	class FBodies;
}

/**
 * The room a person's motion takes: every place their body is in at any moment of the show, cut into layers by height,
 * each layer as far out as the body ever comes in each direction round it.
 */
namespace Perihelion::CrowdSweeps
{
	/**
	 * The directions a layer is measured in, evenly round.
	 */
	inline constexpr int32 WayCount = 24;

	/**
	 * How high a layer is, centimetres.
	 */
	inline constexpr double LayerHeight = 6.0;

	/**
	 * The layers of a person, from their feet to over their raised hands.
	 */
	inline constexpr int32 LayerCount = 48;

	/**
	 * How far a layer reaches in a direction where nothing of the body is, centimetres.
	 */
	inline constexpr float Nowhere = -1.0e6f;

	/**
	 * How far a body comes from the line it stands on, by layer and by direction, centimetres.
	 */
	struct FSweep
	{
		/**
		 * The distances, layer by layer from the lowest, `WayCount` each.
		 */
		TStaticArray<float, LayerCount * WayCount> Out;

		/**
		 * The height of the lowest layer's foot, in layers over the hall's floor.
		 */
		int32 First = 0;

		/**
		 * One that reaches nowhere.
		 */
		FSweep() : Out(InPlace, Nowhere)
		{
		}
	};

	/**
	 * A direction of a layer, of unit length.
	 */
	FVector2f Way(int32 Index);

	/**
	 * The sweeps of every track on every body.
	 */
	class FSweeps
	{
	public:
		/**
		 * Plays every track through all it can do: the show's loop, and the desk holding the crowd's energy anywhere
		 * from none to all.
		 */
		FSweeps(const UPerihelionCrowd& Crowd, const CrowdContacts::FBodies& Bodies);

		/**
		 * The sweep of a track on a body, in the space of the body's mesh.
		 */
		const FSweep& Of(const int32 Track, const int32 Body) const
		{
			return Swept[Track * BodyCount + Body];
		}

		/**
		 * That sweep where a person stands, in Unreal's world but for where they stand on the floor: turned, as tall
		 * and as broad as they are, and as high as their feet.
		 */
		FSweep Standing(int32 Track, int32 Body, const FTransform& Placement) const;

	private:
		/**
		 * The bodies of the cast.
		 */
		int32 BodyCount = 0;

		/**
		 * The sweeps, body by body for each track; a phone track's with the phone in the hand.
		 */
		TArray<FSweep> Swept;
	};

	/**
	 * How deep two sweeps lie in each other.
	 */
	struct FOverlap
	{
		/**
		 * How deep at the deepest layer, centimetres; negative how far they stand apart.
		 */
		float Depth = Nowhere;

		/**
		 * The way the first has to go to come free, of unit length.
		 */
		FVector2f Away = FVector2f::ZeroVector;
	};

	/**
	 * How deep the sweeps of two people lie in each other, the second standing at an offset from the first,
	 * centimetres.
	 */
	FOverlap Overlap(const FSweep& First, const FSweep& Second, const FVector2f& Offset);
}

#endif
