#pragma once

#include "CoreMinimal.h"

#if WITH_EDITOR

struct FPerihelionCrowdPlace;
class UPerihelionCrowd;

/**
 * Settles the audience so that nobody passes through anybody: everyone is given the room their own motion sweeps over
 * the show's whole loop, whatever the desk does with the crowd's energy. The Generator does it once, after the bodies
 * and the repertoire; the stage only reads the places.
 */
namespace Perihelion::CrowdSettlement
{
	/**
	 * How a settling came out.
	 */
	struct FSettled
	{
		/**
		 * A place for everyone the layout lays, in its order.
		 */
		TArray<FPerihelionCrowdPlace> Places;

		/**
		 * The people whose sweeps still lie in a neighbour's or a barrier's, by their places' numbers.
		 */
		TArray<int32> Unsettled;

		/**
		 * The deepest of those, centimetres.
		 */
		double Deepest = 0.0;

		/**
		 * How far people were moved on average from where the layout laid them, metres.
		 */
		double MeanMove = 0.0;

		/**
		 * The farthest anybody was moved, metres.
		 */
		double FarthestMove = 0.0;
	};

	/**
	 * Settles the audience of a crowd whose bodies and repertoire are there. The same crowd always settles alike.
	 */
	PERIHELION_API FSettled Settle(const UPerihelionCrowd& Crowd);
}

#endif
