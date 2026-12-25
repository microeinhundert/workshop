#pragma once

#include "CoreMinimal.h"

/**
 * Which classes the stage creates its parts from.
 */
namespace Perihelion::StagePartClasses
{
	/**
	 * The classes of candidates the stage creates a part of: native, neither abstract nor deprecated nor replaced by a
	 * newer version, in the order of their names.
	 */
	TArray<UClass*> Select(TConstArrayView<UClass*> Candidates);

	/**
	 * The stage part classes of the loaded modules, selected as `Select` selects them.
	 */
	TArray<UClass*> Discover();
}
