#pragma once

#include "CoreMinimal.h"

namespace Perihelion
{
	/**
	 * Which Clip of a Score it is, by where its document has it.
	 */
	struct FClipPlace
	{
		/**
		 * Its Lane, by its place in the Score.
		 */
		int32 Lane = INDEX_NONE;

		/**
		 * The Clip, by its place in the Lane.
		 */
		int32 Clip = INDEX_NONE;

		/**
		 * Whether two are the same Clip.
		 */
		bool operator==(const FClipPlace& Other) const = default;
	};
}
