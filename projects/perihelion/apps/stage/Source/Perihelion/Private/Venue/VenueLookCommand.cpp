#include "Camera/CameraActor.h"
#include "Camera/CameraComponent.h"
#include "Engine/StaticMeshActor.h"
#include "Engine/World.h"
#include "EngineUtils.h"
#include "HAL/IConsoleManager.h"
#include "Logging/StructuredLog.h"

#include "StageSpace.h"

namespace
{
	/** The frame's aspect, for the horizontal field of view a vertical one gives. */
	constexpr double FrameAspect = 16.0 / 9.0;

	/**
	 * Puts the map's audience camera where a view of the design reference stands, to compare a capture with its frame: its position (metres), its orientation as a quaternion and its vertical
	 * field of view (degrees), all in the stage plan, the camera looking along its -z with +y up. With `hideprobe` as a ninth argument it also hides the probe map's stand-in meshes.
	 */
	FAutoConsoleCommandWithWorldAndArgs LookCommand(TEXT("Perihelion.Venue.Look"), TEXT("Perihelion.Venue.Look <x> <y> <z> <qx> <qy> <qz> <qw> <vertical fov> [hideprobe]: puts the audience camera at a view of the stage plan."),
		FConsoleCommandWithWorldAndArgsDelegate::CreateLambda([](const TArray<FString>& Arguments, UWorld* World) {
			if (Arguments.Num() < 8 || !World)
			{
				UE_LOGFMT(LogConsoleResponse, Warning, "Perihelion.Venue.Look needs a position, a quaternion and a vertical field of view.");

				return;
			}

			TArray<double> Values;

			for (int32 Index = 0; Index < 8; ++Index)
			{
				Values.Add(FCString::Atod(*Arguments[Index]));
			}

			const FQuat Orientation = FQuat(Values[3], Values[4], Values[5], Values[6]).GetNormalized();
			const FVector Forward = Perihelion::StageSpace::Direction(Orientation.RotateVector(FVector(0.0, 0.0, -1.0)));
			const FVector Up = Perihelion::StageSpace::Direction(Orientation.RotateVector(FVector(0.0, 1.0, 0.0)));
			const double HorizontalFieldOfView = FMath::RadiansToDegrees(2.0 * FMath::Atan(FMath::Tan(FMath::DegreesToRadians(Values[7]) / 2.0) * FrameAspect));

			for (TActorIterator<ACameraActor> Camera(World); Camera; ++Camera)
			{
				if (Camera->GetName().StartsWith(TEXT("AudienceCamera")))
				{
					Camera->SetActorLocationAndRotation(Perihelion::StageSpace::Position(FVector(Values[0], Values[1], Values[2])), FRotationMatrix::MakeFromXZ(Forward, Up).Rotator());
					Camera->GetCameraComponent()->SetFieldOfView(HorizontalFieldOfView);
				}
			}

			if (Arguments.Num() > 8 && Arguments[8] == TEXT("hideprobe"))
			{
				for (TActorIterator<AStaticMeshActor> Probe(World); Probe; ++Probe)
				{
					Probe->SetActorHiddenInGame(true);
				}
			}
		}));
}
