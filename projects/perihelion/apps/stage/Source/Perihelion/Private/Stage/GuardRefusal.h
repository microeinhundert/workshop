#pragma once

#include "Containers/UnrealString.h"
#include "Misc/Optional.h"

namespace Perihelion::RemoteControlGuard
{
	/**
	 * Why a request may not go on.
	 */
	struct FRefusal
	{
		/**
		 * The reason as the answer gives it; it starts with the path of the field where one is refused.
		 */
		FString Message;

		/**
		 * The path of the field refused (`Command.Fixtures[3].Parameters.Pan`); none where the request is refused as a
		 * whole.
		 */
		TOptional<FString> Field;
	};
}
