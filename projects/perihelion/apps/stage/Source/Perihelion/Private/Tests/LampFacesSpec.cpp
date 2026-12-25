#include "Misc/AutomationTest.h"

#include "Components/StaticMeshComponent.h"
#include "HAL/IConsoleManager.h"

#include "Light/LampFaces.h"

#if WITH_DEV_AUTOMATION_TESTS

/**
 * Whether the lit faces of the lamps under the roof stand in the way of light.
 */
BEGIN_DEFINE_SPEC(FLampFacesSpec, "Perihelion.LampFaces", EAutomationTestFlags::ProductFilter | EAutomationTestFlags_ApplicationContextMask)

END_DEFINE_SPEC(FLampFacesSpec)

void FLampFacesSpec::Define()
{
	using namespace Perihelion;

	It(TEXT("puts a lamp's faces in the way of light, and leaves them out of it where the switch says so"), [this]() {
		IConsoleVariable* const StopLight = IConsoleManager::Get().FindConsoleVariable(TEXT("Perihelion.LampFaces.StopLight"));
		UStaticMeshComponent* const Faces = NewObject<UStaticMeshComponent>();

		if (!TestNotNull(TEXT("The switch"), StopLight))
		{
			return;
		}

		LampFaces::Place(*Faces);
		TestTrue(TEXT("In the way of light"), Faces->bVisibleInRayTracing && Faces->CastShadow);

		StopLight->Set(false, ECVF_SetByConsole);
		LampFaces::Place(*Faces);
		StopLight->Set(true, ECVF_SetByConsole);
		TestFalse(TEXT("Switched off, in the ray-traced scene"), Faces->bVisibleInRayTracing != 0);
		TestFalse(TEXT("Switched off, casting shadows"), Faces->CastShadow != 0);
	});
}

#endif
