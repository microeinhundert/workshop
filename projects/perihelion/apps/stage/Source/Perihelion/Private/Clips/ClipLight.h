#pragma once

#include "Clips/ClipPlace.h"

namespace Perihelion
{
	/**
	 * What a Clip gives of the light of something several may light.
	 */
	struct FClipLight
	{
		/**
		 * The Clip.
		 */
		FClipPlace Clip;

		/**
		 * Its light, a share of the full light of what it lights.
		 */
		double Light = 0.0;

		/**
		 * Adds the light of a Clip to those of others, each of which is there once.
		 */
		static void Add(TArray<FClipLight>& Lights, const FClipPlace& Clip, double Light);
	};
}
