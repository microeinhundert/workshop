#include "Camera/CameraActor.h"
#include "Camera/CameraComponent.h"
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
	 * Puts the map's audience camera at a view of the stage plan, to set a capture beside the design reference's frame of the same view: its position (metres), its pitch and yaw (degrees, the
	 * reference's camera angles: yaw about the plan's y, then pitch about the camera's x; at 0 and 0 it looks along -z, at the LED wall, with +y up) and its vertical field of view (degrees). Run it
	 * in a game with `-ExecCmds="Perihelion.Look …"` to place a capture.
	 */
	FAutoConsoleCommandWithWorldAndArgs LookCommand(TEXT("Perihelion.Look"), TEXT("Perihelion.Look <x> <y> <z> <pitch> <yaw> <vertical fov>: puts the audience camera at a view of the stage plan (metres, degrees)."),
		FConsoleCommandWithWorldAndArgsDelegate::CreateLambda([](const TArray<FString>& Arguments, UWorld* World) {
			if (Arguments.Num() != 6 || !World)
			{
				UE_LOGFMT(LogConsoleResponse, Warning, "Perihelion.Look needs a position, a pitch, a yaw and a vertical field of view.");

				return;
			}

			TArray<double> Values;

			for (const FString& Argument : Arguments)
			{
				Values.Add(FCString::Atod(*Argument));
			}

			const FQuat Orientation = FQuat(FVector::YAxisVector, FMath::DegreesToRadians(Values[4])) * FQuat(FVector::XAxisVector, FMath::DegreesToRadians(Values[3]));
			const FVector Forward = Perihelion::StageSpace::Direction(Orientation.RotateVector(FVector(0.0, 0.0, -1.0)));
			const FVector Up = Perihelion::StageSpace::Direction(Orientation.RotateVector(FVector::YAxisVector));
			const double HorizontalFieldOfView = FMath::RadiansToDegrees(2.0 * FMath::Atan(FMath::Tan(FMath::DegreesToRadians(Values[5]) / 2.0) * FrameAspect));

			for (TActorIterator<ACameraActor> Camera(World); Camera; ++Camera)
			{
				if (Camera->GetName().StartsWith(TEXT("AudienceCamera")))
				{
					Camera->SetActorLocationAndRotation(Perihelion::StageSpace::Position(FVector(Values[0], Values[1], Values[2])), FRotationMatrix::MakeFromXZ(Forward, Up).Rotator());
					Camera->GetCameraComponent()->SetFieldOfView(HorizontalFieldOfView);
					UE_LOGFMT(LogConsoleResponse, Display, "The audience camera looks from {View}.", FString::Join(Arguments, TEXT(" ")));
				}
			}
		}));
}
