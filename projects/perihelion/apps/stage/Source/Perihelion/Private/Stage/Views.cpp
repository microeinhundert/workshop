#include "Views.h"

#include "Math/RotationMatrix.h"
#include "UObject/Class.h"

#include "PropsLayout.h"
#include "StageSpace.h"
#include "VenueLayout.h"

namespace Perihelion::Views
{
	namespace
	{
		using PropsLayout::SoloSetOrigin;

		/**
		 * The steepest a camera looks down or up, degrees: short of straight, where its up would turn over.
		 */
		constexpr double SteepestPitch = 89.0;

		/**
		 * One view as the design sheet gives it (`projects/perihelion/docs/rebuild-plan.md`), before the watcher turns,
		 * tilts or zooms it.
		 */
		struct FViewDesign
		{
			/**
			 * The camera's place in the stage plan, metres.
			 */
			FVector Position;

			/**
			 * The turn about the vertical, degrees: 0 looks upstage at the LED wall, positive turns to the left.
			 */
			double Yaw;

			/**
			 * The tilt, degrees: positive looks up.
			 */
			double Pitch;

			/**
			 * The height of the view at zoom 1 on a 16:9 screen, degrees.
			 */
			double VerticalFieldOfView;
		};

		/**
		 * The acts in which the show opens up: the Floor view moves off to the right and the floor's views widen.
		 */
		constexpr int32 FirstOpenAct = 4;

		/**
		 * The field of view of the Floor, In crowd and Crane views in the open acts, degrees.
		 */
		constexpr double OpenFieldOfView = 65.0;

		/**
		 * The front of the booth's worktop, where the performer plays, metres: what every view but Solo focuses on.
		 */
		const FVector BoothWorktop(0.0, VenueLayout::BoothDeskTop, 0.65);

		/**
		 * The solo set's moving head, hung over its deck, relative to the set's origin, metres: what the Solo view
		 * focuses on.
		 */
		const FVector SoloFixture(0.0, 10.13, 4.0);

		/**
		 * The crane's base: it stands at the back of the hall, 42 m out, and sways about 10 m up.
		 */
		const FVector CraneBase(0.0, 10.0, 42.0);

		/**
		 * How far the crane sways across either way, metres.
		 */
		constexpr double CraneSwayAcross = 13.0;

		/**
		 * The time one sway across and back takes, seconds.
		 */
		constexpr double CraneSwayAcrossPeriod = 36.96;

		/**
		 * How far the crane rises and falls either way, metres.
		 */
		constexpr double CraneSwayUp = 3.0;

		/**
		 * The time one rise and fall takes, seconds.
		 */
		constexpr double CraneSwayUpPeriod = 27.32;

		/**
		 * The tilt the Solo view gains as it zooms all the way in, degrees: it rises from the set's base to the hero
		 * fixture.
		 */
		constexpr double SoloZoomTilt = 19.54;

		/**
		 * The tilt the Booth view loses as it zooms all the way in, degrees: it drops from the crowd to the performer's
		 * hands.
		 */
		constexpr double BoothZoomTilt = 16.33;

		/**
		 * The tilt the Booth view loses so in the open acts, degrees.
		 */
		constexpr double BoothOpenZoomTilt = 21.03;

		/**
		 * The turn the Stage view makes as it zooms all the way in, degrees: it swings from the stage's width to the
		 * booth.
		 */
		constexpr double StageZoomTurn = 10.43;

		/**
		 * The design sheet, in the order of `EPerihelionView`, for the closed acts (0 to 3). The crane's place and turn
		 * move; its row holds its base and tilt.
		 */
		const FViewDesign Sheet[ViewCount] = {
			{FVector(0.0, 2.58, 34.0), 0.0, 11.75, 54.0},
			{FVector(0.0, 1.67, 27.0), 0.0, 13.75, 54.0},
			{CraneBase, 0.0, 0.29, 54.0},
			{FVector(0.0, 4.995, -5.84), 180.0, -9.68, 59.0},
			{SoloSetOrigin + FVector(0.0, 3.55, 16.0), 0.0, 10.77, 54.0},
			{FVector(11.11, 2.35, 5.69), 75.86, -11.4, 53.0},
			{FVector(-12.6, 8.32, -12.1), 209.79, -6.53, 61.0},
			{FVector(0.0, 1.78, 5.76), 180.0, -6.02, 68.0},
		};

		/**
		 * The Floor view in the open acts: off to the right, turned back toward the stage's centre.
		 */
		const FViewDesign OpenFloor{FVector(17.3, 2.25, 32.0), 43.2, 14.04, OpenFieldOfView};

		/**
		 * A swing of an amplitude and a period at a moment, starting at its centre (`Sine`) or at its top (`Cosine`).
		 */
		double Sway(const double Seconds, const double Amplitude, const double Period, const bool bStartsAtTop)
		{
			const double Phase = UE_DOUBLE_TWO_PI * Seconds / Period;

			return Amplitude * (bStartsAtTop ? FMath::Cos(Phase) : FMath::Sin(Phase));
		}

		/**
		 * The turn, degrees, that faces a camera at a place toward the stage's centre (x = 0, z = 0), as the crane
		 * keeps it.
		 */
		double YawToStageCentre(const FVector& Position)
		{
			return FMath::RadiansToDegrees(FMath::Atan2(Position.X, Position.Z));
		}

		/**
		 * The direction a yaw and a pitch look in, in the stage plan's frame.
		 */
		FVector Forward(const double Yaw, const double Pitch)
		{
			const double YawRadians = FMath::DegreesToRadians(Yaw);
			const double PitchRadians = FMath::DegreesToRadians(Pitch);

			return FVector(-FMath::Sin(YawRadians) * FMath::Cos(PitchRadians), FMath::Sin(PitchRadians), -FMath::Cos(YawRadians) * FMath::Cos(PitchRadians));
		}

		/**
		 * The camera's up for a yaw and a pitch, in the stage plan's frame: it never rolls.
		 */
		FVector Up(const double Yaw, const double Pitch)
		{
			const double YawRadians = FMath::DegreesToRadians(Yaw);
			const double PitchRadians = FMath::DegreesToRadians(Pitch);

			return FVector(FMath::Sin(YawRadians) * FMath::Sin(PitchRadians), FMath::Cos(PitchRadians), FMath::Cos(YawRadians) * FMath::Sin(PitchRadians));
		}

		/**
		 * How far a zoom has gone toward a close-up, 0 at zoom 1 and toward 1 as it closes in.
		 */
		double ZoomProgress(const double Zoom)
		{
			return 1.0 - 1.0 / Zoom;
		}
	}

	FViewPose At(const EPerihelionView View, const int32 Act, const double Seconds, const double Zoom, const double Yaw, const double Pitch)
	{
		const bool bIsOpenAct = Act >= FirstOpenAct;
		FViewDesign Design = View == EPerihelionView::Floor && bIsOpenAct ? OpenFloor : Sheet[static_cast<int32>(View)];

		switch (View)
		{
			case EPerihelionView::InCrowd:
			{
				Design.VerticalFieldOfView = bIsOpenAct ? OpenFieldOfView : Design.VerticalFieldOfView;
				break;
			}
			case EPerihelionView::Crane:
			{
				Design.Position += FVector(Sway(Seconds, CraneSwayAcross, CraneSwayAcrossPeriod, false), Sway(Seconds, CraneSwayUp, CraneSwayUpPeriod, true), 0.0);
				Design.Yaw = YawToStageCentre(Design.Position);
				Design.VerticalFieldOfView = bIsOpenAct ? OpenFieldOfView : Design.VerticalFieldOfView;
				break;
			}
			case EPerihelionView::Booth:
			{
				Design.Pitch -= (bIsOpenAct ? BoothOpenZoomTilt : BoothZoomTilt) * ZoomProgress(Zoom);
				break;
			}
			case EPerihelionView::Solo:
			{
				Design.Pitch += SoloZoomTilt * ZoomProgress(Zoom * Zoom);
				break;
			}
			case EPerihelionView::Stage:
			{
				Design.Yaw -= StageZoomTurn * ZoomProgress(Zoom);
				break;
			}
			case EPerihelionView::Floor:
			case EPerihelionView::Hall:
			case EPerihelionView::FrontRow:
			{
				break;
			}
		}

		return {
			.Position = Design.Position,
			.Yaw = FRotator::NormalizeAxis(Design.Yaw + Yaw),
			.Pitch = FMath::Clamp(Design.Pitch + Pitch, -SteepestPitch, SteepestPitch),
			.VerticalFieldOfView = Design.VerticalFieldOfView,
			.Zoom = Zoom,
			.FocusPoint = View == EPerihelionView::Solo ? SoloSetOrigin + SoloFixture : BoothWorktop,
		};
	}

	FCameraPlaces Places(const int32 Act, const double Seconds)
	{
		FCameraPlaces Cameras;

		for (int32 View = 0; View < ViewCount; ++View)
		{
			Cameras.Add(At(static_cast<EPerihelionView>(View), Act, Seconds, 1.0, 0.0, 0.0).Position);
		}

		return Cameras;
	}

	FTransform Placement(const FViewPose& Pose)
	{
		const FVector Forward = StageSpace::Direction(Views::Forward(Pose.Yaw, Pose.Pitch));
		const FVector Up = StageSpace::Direction(Views::Up(Pose.Yaw, Pose.Pitch));

		return FTransform(FRotationMatrix::MakeFromXZ(Forward, Up).ToQuat(), StageSpace::Position(Pose.Position));
	}

	FViewLens Lens(const FViewPose& Pose, const double Aspect)
	{
		// A screen narrower than 85:54 opens the view upward of its design, up to 96°, so the stage's width stays in
		// the frame.
		const double VerticalFieldOfView = FMath::Max(Pose.VerticalFieldOfView, FMath::Min(96.0, 85.0 / Aspect));
		FViewLens Lens;

		Lens.FocalLength = Lens.SensorHeight / 2.0 / FMath::Tan(FMath::DegreesToRadians(VerticalFieldOfView) / 2.0) * Pose.Zoom;
		Lens.FocusDistance = FVector::Distance(StageSpace::Position(Pose.Position), StageSpace::Position(Pose.FocusPoint));

		return Lens;
	}

	TOptional<EPerihelionView> FromName(const FStringView Name)
	{
		const FString Wanted = FString(Name).Replace(TEXT("-"), TEXT(""));
		const UEnum* const Enum = StaticEnum<EPerihelionView>();

		for (int32 View = 0; View < ViewCount; ++View)
		{
			if (!Wanted.IsEmpty() && Enum->GetNameStringByIndex(View).Equals(Wanted, ESearchCase::IgnoreCase))
			{
				return static_cast<EPerihelionView>(Enum->GetValueByIndex(View));
			}
		}

		return {};
	}
}
