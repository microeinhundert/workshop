#pragma once

#include "CoreMinimal.h"

class UPrimitiveComponent;

namespace Perihelion::LampFaces
{
	/**
	 * Puts the lit faces of a lamp in the way of others' light, as its body is, or leaves them out of the scene the
	 * lights' rays are traced in, as `Perihelion.LampFaces.StopLight` says while the stage is built.
	 */
	void Place(UPrimitiveComponent& Faces);
}
