#include "Capture/CaptureCamera.h"

#include "Misc/Parse.h"

#include "StageSpace.h"

namespace Perihelion
{
	namespace
	{
		/**
		 * The switch that places the camera.
		 */
		constexpr const TCHAR* CameraSwitch = TEXT("PerihelionCamera=");

		/**
		 * The switch that names what it looks at.
		 */
		constexpr const TCHAR* TargetSwitch = TEXT("PerihelionTarget=");

		/**
		 * The switch that sets its focal length.
		 */
		constexpr const TCHAR* FocalLengthSwitch = TEXT("PerihelionFocalLength=");

		/**
		 * The shortest focal length a cine lens on the stage camera's sensor has, millimetres.
		 */
		constexpr double ShortestFocalLength = 4.0;

		/**
		 * The longest focal length such a lens has, millimetres.
		 */
		constexpr double LongestFocalLength = 1000.0;

		/**
		 * A point written as three finite numbers joined by commas, metres; none for anything else.
		 */
		TOptional<FVector> ReadPoint(const FString& Text)
		{
			TArray<FString> Parts;
			Text.ParseIntoArray(Parts, TEXT(","), false);

			if (Parts.Num() != 3)
			{
				return {};
			}

			FVector Point;

			for (int32 Axis = 0; Axis < 3; ++Axis)
			{
				const FString Part = Parts[Axis].TrimStartAndEnd();

				if (!Part.IsNumeric() || !FMath::IsFinite(FCString::Atod(*Part)))
				{
					return {};
				}

				Point[Axis] = FCString::Atod(*Part);
			}

			return Point;
		}

		/**
		 * The point a switch gives; none where the command line lacks it; an error, naming the switch, where it cannot
		 * be read.
		 */
		TValueOrError<TOptional<FVector>, FString> PointSwitch(const TCHAR* const CommandLine, const TCHAR* const Switch)
		{
			FString Text;

			if (!FParse::Value(CommandLine, Switch, Text, false))
			{
				return MakeValue(TOptional<FVector>());
			}

			const TOptional<FVector> Point = ReadPoint(Text);

			if (!Point)
			{
				return MakeError(FString::Printf(TEXT("-%s%s is no point: it takes three numbers of metres joined by commas, across, up and toward the audience."), Switch, *Text));
			}

			return MakeValue(Point);
		}
	}

	TValueOrError<TOptional<FCaptureCamera>, FString> FCaptureCamera::Parse(const TCHAR* const CommandLine)
	{
		TValueOrError<TOptional<FVector>, FString> Position = PointSwitch(CommandLine, CameraSwitch);
		TValueOrError<TOptional<FVector>, FString> Target = PointSwitch(CommandLine, TargetSwitch);

		if (Position.HasError())
		{
			return MakeError(Position.StealError());
		}

		if (Target.HasError())
		{
			return MakeError(Target.StealError());
		}

		if (!Position.GetValue() && !Target.GetValue())
		{
			return MakeValue(TOptional<FCaptureCamera>());
		}

		if (!Position.GetValue() || !Target.GetValue())
		{
			return MakeError(FString::Printf(TEXT("-%s and -%s place a capture's camera together: one is missing."), CameraSwitch, TargetSwitch));
		}

		FCaptureCamera Camera{.Position = *Position.GetValue(), .Target = *Target.GetValue()};

		if (Camera.Position.Equals(Camera.Target, UE_KINDA_SMALL_NUMBER))
		{
			return MakeError(FString::Printf(TEXT("-%s stands on its -%s, so it looks nowhere."), CameraSwitch, TargetSwitch));
		}

		FString FocalLength;

		if (FParse::Value(CommandLine, FocalLengthSwitch, FocalLength))
		{
			const double Millimetres = FCString::Atod(*FocalLength);

			if (!FocalLength.IsNumeric() || !FMath::IsWithinInclusive(Millimetres, ShortestFocalLength, LongestFocalLength))
			{
				return MakeError(FString::Printf(TEXT("-%s%s is no focal length: it takes millimetres from %.0f to %.0f."), FocalLengthSwitch, *FocalLength, ShortestFocalLength, LongestFocalLength));
			}

			Camera.FocalLength = Millimetres;
		}

		return MakeValue(Camera);
	}

	FTransform FCaptureCamera::Placement() const
	{
		const FVector Forward = StageSpace::Direction(Target - Position).GetSafeNormal();

		// Level wherever it can be; looking straight up or down there is no level, and the camera keeps the way toward
		// the audience as its top.
		const FVector Top = FMath::Abs(Forward.Z) > 0.9999 ? StageSpace::Direction(FVector(0.0, 0.0, 1.0)) : FVector::UpVector;
		const FMatrix Rotation = FRotationMatrix::MakeFromXZ(Forward, Top);

		return FTransform(Rotation.ToQuat(), StageSpace::Position(Position));
	}

	double FCaptureCamera::FocusDistance() const
	{
		return FVector::Distance(Position, Target) * StageSpace::CentimetresPerMetre;
	}
}
