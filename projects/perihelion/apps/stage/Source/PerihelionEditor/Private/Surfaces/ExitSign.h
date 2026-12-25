#pragma once

#include "CoreMinimal.h"

/**
 * The hall's exit sign, two square fields side by side: on the left the escape sign E002 of ISO 7010, a figure running
 * through a doorway, and on the right the arrow for the movement of people of ISO 3864-3 (its type D), down to the exit
 * under the sign.
 */
namespace Perihelion::ExitSign
{
	/**
	 * Whether a point of the sign's face is white, the rest being green. The face runs from (0, 0) at its top left to
	 * (1, 1) at its bottom right.
	 */
	bool IsWhite(const FVector2D& Face);
}
