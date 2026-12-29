#pragma once

#include "CoreMinimal.h"
#include "Templates/ValueOrError.h"

namespace Perihelion
{
	/**
	 * A camera a capture places by hand for a close-up, which the Views do not frame: where it stands and what
	 * it looks at, in the stage plan's metres, and its lens's focal length. A run's command line gives it as
	 * `-PerihelionCamera=<x>,<y>,<z> -PerihelionTarget=<x>,<y>,<z> [-PerihelionFocalLength=<millimetres>]`,
	 * which the workspace's capture command passes.
	 */
	struct FCaptureCamera
	{
		/**
		 * Where the camera stands, metres.
		 */
		FVector Position = FVector::ZeroVector;

		/**
		 * The point it looks at and focuses on, metres.
		 */
		FVector Target = FVector::ZeroVector;

		/**
		 * The lens's focal length on the stage camera's sensor, millimetres.
		 */
		double FocalLength = 50.0;

		/**
		 * The lens's aperture, an f-number: closed down as for a photograph of a product, so a fixture two metres off
		 * is sharp from its base to its lens. A View's own aperture would leave a few centimetres of it sharp. The
		 * picture is as bright as the View's either way (`CameraLens::StopDown`).
		 */
		static constexpr double Aperture = 16.0;

		/**
		 * The camera a command line places; none where it names no camera. Fails, naming the switch, for a
		 * camera without a target, a point or a lens it cannot read, and a camera standing on its target.
		 */
		static TValueOrError<TOptional<FCaptureCamera>, FString> Parse(const TCHAR* CommandLine);

		/**
		 * Where the camera stands in Unreal's world, pointed at its target and not rolled.
		 */
		FTransform Placement() const;

		/**
		 * How far the lens focuses, centimetres: the target's distance.
		 */
		double FocusDistance() const;
	};
}
