#include "Light/LampFaces.h"

#include "Components/PrimitiveComponent.h"
#include "HAL/IConsoleManager.h"

namespace Perihelion::LampFaces
{
	namespace
	{
		/**
		 * Whether the faces stop light.
		 */
		TAutoConsoleVariable<bool> StopLight(TEXT("Perihelion.LampFaces.StopLight"), true, TEXT("Whether the lit faces of the strobes and the pixel tubes stand in the ray-traced scene and stop light, read as the game starts; 0 leaves that to their bodies."));
	}

	void Place(UPrimitiveComponent& Faces)
	{
		const bool bShouldStop = StopLight.GetValueOnGameThread();
		Faces.SetCastShadow(bShouldStop);
		Faces.bVisibleInRayTracing = bShouldStop;
	}
}
