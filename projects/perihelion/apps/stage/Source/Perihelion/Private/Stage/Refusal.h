#pragma once

#include "Containers/UnrealString.h"
#include "Misc/Optional.h"

namespace Perihelion
{
	/**
	 * Why a command, or the request that carries one, may not go on.
	 */
	struct FRefusal
	{
		/**
		 * The reason as the answer gives it; it starts with the path of the field where one is refused.
		 */
		FString Message;

		/**
		 * The path of the field refused (`Command.Fixtures[3].Parameters.Pan`);
		 * none where the request is refused as a whole.
		 */
		TOptional<FString> Field;
	};

	/**
	 * A refusal of one field: the message starts with the field's path, and the rest
	 * says why (` is 400, outside -270 to 270.`). A number in it has ten digits at
	 * most (`%.10g`), so every whole number an integer field takes is written out.
	 */
	inline FRefusal Refused(const FString& Field, const FString& Why)
	{
		return {Field + Why, Field};
	}

	/**
	 * A refusal of the request as a whole, of no one field.
	 */
	inline FRefusal Refused(FString Message)
	{
		return {MoveTemp(Message), {}};
	}
}
