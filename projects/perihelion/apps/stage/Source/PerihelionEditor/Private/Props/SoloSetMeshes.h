#pragma once

#include "CoreMinimal.h"

#include "Kernel/PlanModel.h"

/**
 * The solo view's set: the bar's steel in the bar's frame, which `PropsLayout::SoloBar` places, and the deck in the
 * set's frame. Its trusses are package B1's lattice.
 */
namespace Perihelion::SoloSetMeshes
{
	/**
	 * The material ids of `Steel`.
	 */
	enum class ESoloSteel : int32
	{
		/**
		 * The posts' black feet.
		 */
		Black,

		/**
		 * The metal blocks under the bar's ends.
		 */
		Metal,
	};

	/**
	 * The posts' feet and the blocks under the bar's ends, in the bar's frame.
	 */
	FPlanModel Steel();

	/**
	 * The deck: a 50 by 45 m floor at the deck's height, facing up; drawn with one material, id 0.
	 */
	FPlanModel Deck();
}
