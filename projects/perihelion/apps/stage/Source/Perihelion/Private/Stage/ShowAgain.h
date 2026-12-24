#pragma once

#include "CoreMinimal.h"
#include "HAL/IConsoleManager.h"

namespace Perihelion
{
	/**
	 * What a console switch of a part calls once it has changed: has every stage in play show its frame again, which a
	 * held moment is shown once and not again otherwise.
	 */
	FConsoleVariableDelegate ShowsAgain();
}
