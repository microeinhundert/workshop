#include "Misc/AutomationTest.h"

#include "PropsLayout.h"
#include "StageSpace.h"
#include "Views.h"

#if WITH_DEV_AUTOMATION_TESTS

namespace
{
	/**
	 * A millimetre in centimetres, Unreal's unit: how close a camera's place must be.
	 */
	constexpr double Millimetre = 0.1;

	/**
	 * A tenth of a degree: how close an angle must be.
	 */
	constexpr double TenthOfDegree = 0.1;

	/**
	 * The vertical field of view a lens shows on a sensor, degrees.
	 */
	double VerticalFieldOfView(const Perihelion::FViewLens& Lens)
	{
		return FMath::RadiansToDegrees(2.0 * FMath::Atan(Lens.SensorHeight / 2.0 / Lens.FocalLength));
	}
}

/**
 * Where each View's camera stands, what it looks at and through which lens, over the show and under the watcher's turn
 * and zoom.
 */
BEGIN_DEFINE_SPEC(FViewsSpec, "Perihelion.Views", EAutomationTestFlags::ProductFilter | EAutomationTestFlags_ApplicationContextMask)
END_DEFINE_SPEC(FViewsSpec)

void FViewsSpec::Define()
{
	using namespace Perihelion;

	Describe(TEXT("Placement"), [this]() {
		It(TEXT("stands the Floor camera 34 m in front of the stage at 2.58 m, looking upstage and slightly up"), [this]() {
			const FTransform Placement = Views::Placement(Views::At(EPerihelionView::Floor, 0, 0.0, 1.0, 0.0, 0.0));

			TestTrue(TEXT("Location"), Placement.GetLocation().Equals(FVector(-3400.0, 0.0, 258.0), Millimetre));
			TestEqual(TEXT("Yaw"), Placement.Rotator().Yaw, 0.0, TenthOfDegree);
			TestEqual(TEXT("Pitch"), Placement.Rotator().Pitch, 11.75, TenthOfDegree);
			TestEqual(TEXT("Roll"), Placement.Rotator().Roll, 0.0, TenthOfDegree);
		});

		It(TEXT("turns the Booth camera around to face the crowd"), [this]() {
			const FTransform Placement = Views::Placement(Views::At(EPerihelionView::Booth, 0, 0.0, 1.0, 0.0, 0.0));

			TestTrue(TEXT("Location"), Placement.GetLocation().Equals(FVector(584.0, 0.0, 499.5), Millimetre));
			TestTrue(TEXT("Looks toward the audience"), Placement.GetRotation().GetForwardVector().X < -0.95);
		});

		It(TEXT("turns a positive yaw to the watcher's left"), [this]() {
			const FTransform Placement = Views::Placement(Views::At(EPerihelionView::Floor, 0, 0.0, 1.0, 90.0, 0.0));

			const FVector Forward = Placement.GetRotation().GetForwardVector();

			TestEqual(TEXT("Toward the audience"), Forward.X, 0.0, 0.002);
			TestTrue(TEXT("To the left"), Forward.Y < -0.95);
		});
	});

	Describe(TEXT("At"), [this]() {
		It(TEXT("moves the Floor view off to the right and widens it in the open acts"), [this]() {
			const FViewPose Closed = Views::At(EPerihelionView::Floor, 3, 0.0, 1.0, 0.0, 0.0);
			const FViewPose Open = Views::At(EPerihelionView::Floor, 4, 0.0, 1.0, 0.0, 0.0);

			TestTrue(TEXT("Closed position"), Closed.Position.Equals(FVector(0.0, 2.58, 34.0), 0.001));
			TestTrue(TEXT("Open position"), Open.Position.Equals(FVector(17.3, 2.25, 32.0), 0.001));
			TestEqual(TEXT("Open yaw"), Open.Yaw, 43.2, TenthOfDegree);
			TestEqual(TEXT("Closed field of view"), Closed.VerticalFieldOfView, 54.0, TenthOfDegree);
			TestEqual(TEXT("Open field of view"), Open.VerticalFieldOfView, 65.0, TenthOfDegree);
		});

		It(TEXT("sways the crane across and up while it keeps facing the stage's centre"), [this]() {
			const FViewPose Pose = Views::At(EPerihelionView::Crane, 0, 10.0, 1.0, 0.0, 0.0);

			TestTrue(TEXT("Position"), Pose.Position.Equals(FVector(12.892, 8.001, 42.0), 0.001));
			TestEqual(TEXT("Yaw"), Pose.Yaw, 17.06, TenthOfDegree);
		});

		It(TEXT("drops the Booth view toward the performer as it zooms in"), [this]() {
			const FViewPose Wide = Views::At(EPerihelionView::Booth, 0, 0.0, 1.0, 0.0, 0.0);
			const FViewPose Close = Views::At(EPerihelionView::Booth, 0, 0.0, 2.0, 0.0, 0.0);

			TestEqual(TEXT("Wide"), Wide.Pitch, -9.68, TenthOfDegree);
			TestEqual(TEXT("Close"), Close.Pitch, -17.85, TenthOfDegree);
		});

		It(TEXT("stands the Solo view 16 m in front of the solo set and raises it to the moving head as it zooms in"), [this]() {
			const FViewPose Wide = Views::At(EPerihelionView::Solo, 0, 0.0, 1.0, 0.0, 0.0);
			const FViewPose Close = Views::At(EPerihelionView::Solo, 0, 0.0, 2.0, 0.0, 0.0);

			TestTrue(TEXT("Position on the set"), (Wide.Position - PropsLayout::SoloSetOrigin).Equals(FVector(0.0, 3.55, 16.0), 0.001));
			TestTrue(TEXT("Focus on the moving head"), (Wide.FocusPoint - PropsLayout::SoloSetOrigin).Equals(FVector(0.0, 10.13, 4.0), 0.001));
			TestEqual(TEXT("Wide"), Wide.Pitch, 10.77, TenthOfDegree);
			TestEqual(TEXT("Close"), Close.Pitch, 25.43, TenthOfDegree);
		});

		It(TEXT("adds the watcher's turn and tilt to the view's own"), [this]() {
			const FViewPose Pose = Views::At(EPerihelionView::Hall, 0, 0.0, 1.0, -20.0, 5.0);

			TestEqual(TEXT("Yaw, within a half turn"), Pose.Yaw, -170.21, TenthOfDegree);
			TestEqual(TEXT("Pitch"), Pose.Pitch, -1.53, TenthOfDegree);
		});

		It(TEXT("stops the watcher's tilt short of straight up and straight down"), [this]() {
			TestEqual(TEXT("Up"), Views::At(EPerihelionView::Floor, 0, 0.0, 1.0, 0.0, 300.0).Pitch, 89.0, TenthOfDegree);
			TestEqual(TEXT("Down"), Views::At(EPerihelionView::Floor, 0, 0.0, 1.0, 0.0, -300.0).Pitch, -89.0, TenthOfDegree);
		});

		It(TEXT("frames the stage from the crane as the reference's crane does at act 0 beat 4.5 and act 2 beat 68.5"), [this]() {
			/**
			 * Where the design has the crane's camera at one of those moments, in the stage plan.
			 */
			struct FReferenceCrane
			{
				/**
				 * The act of the moment.
				 */
				int32 Act;

				/**
				 * The show time, seconds.
				 */
				double Seconds;

				/**
				 * Where the camera stands, metres.
				 */
				FVector Position;

				/**
				 * The direction it looks in, of length 1 to the digits given.
				 */
				FVector Forward;
			};

			for (const FReferenceCrane& Reference : {FReferenceCrane{0, 2.109375, FVector(4.5625, 12.6538, 42.0), FVector(-0.107993, 0.005000, -0.994139)}, FReferenceCrane{2, 32.109375, FVector(-9.5455, 11.3555, 42.0), FVector(0.221620, 0.005000, -0.975120)}})
			{
				const FTransform Placement = Views::Placement(Views::At(EPerihelionView::Crane, Reference.Act, Reference.Seconds, 1.0, 0.0, 0.0));
				const FVector Forward = Placement.GetRotation().GetForwardVector();
				const FVector Expected = StageSpace::Direction(Reference.Forward.GetSafeNormal());
				const double OffDegrees = FMath::RadiansToDegrees(FMath::Acos(FMath::Clamp(Forward | Expected, -1.0, 1.0)));

				TestTrue(FString::Printf(TEXT("At %.3f s the crane stands within a centimetre of the reference's"), Reference.Seconds), Placement.GetLocation().Equals(StageSpace::Position(Reference.Position), 1.0));
				TestTrue(FString::Printf(TEXT("At %.3f s the crane looks %.3f degrees off the reference's aim"), Reference.Seconds, OffDegrees), OffDegrees <= TenthOfDegree);
				TestEqual(FString::Printf(TEXT("At %.3f s the crane is level"), Reference.Seconds), Placement.Rotator().Roll, 0.0, TenthOfDegree);
			}
		});
	});

	Describe(TEXT("Lens"), [this]() {
		It(TEXT("shows the Floor view 54 degrees high on a 16:9 screen"), [this]() {
			const FViewLens Lens = Views::Lens(Views::At(EPerihelionView::Floor, 0, 0.0, 1.0, 0.0, 0.0), 16.0 / 9.0);

			TestEqual(TEXT("Sensor aspect"), Lens.SensorWidth / Lens.SensorHeight, 16.0 / 9.0, 0.001);
			TestEqual(TEXT("Vertical field of view"), VerticalFieldOfView(Lens), 54.0, TenthOfDegree);
		});

		It(TEXT("halves the height of the view at zoom 2"), [this]() {
			const FViewLens Lens = Views::Lens(Views::At(EPerihelionView::Floor, 0, 0.0, 2.0, 0.0, 0.0), 16.0 / 9.0);

			TestEqual(TEXT("Vertical field of view"), VerticalFieldOfView(Lens), 28.59, TenthOfDegree);
		});

		It(TEXT("opens the view on a narrow screen so the stage's width stays in the frame"), [this]() {
			const FViewLens Lens = Views::Lens(Views::At(EPerihelionView::Floor, 0, 0.0, 1.0, 0.0, 0.0), 1.0);

			TestEqual(TEXT("Vertical field of view"), VerticalFieldOfView(Lens), 85.0, TenthOfDegree);
		});

		It(TEXT("focuses the Floor view on the booth's worktop"), [this]() {
			const FViewLens Lens = Views::Lens(Views::At(EPerihelionView::Floor, 0, 0.0, 1.0, 0.0, 0.0), 16.0 / 9.0);

			TestTrue(TEXT("Focus distance"), Lens.FocusDistance > 3300.0 && Lens.FocusDistance < 3400.0);
		});
	});

	Describe(TEXT("FromName"), [this]() {
		It(TEXT("names a view by its name or in kebab case, ignoring case"), [this]() {
			TestTrue(TEXT("InCrowd"), Views::FromName(TEXT("InCrowd")) == EPerihelionView::InCrowd);
			TestTrue(TEXT("in-crowd"), Views::FromName(TEXT("in-crowd")) == EPerihelionView::InCrowd);
			TestTrue(TEXT("front-row"), Views::FromName(TEXT("FRONT-ROW")) == EPerihelionView::FrontRow);
		});

		It(TEXT("names no view for an unknown or empty name"), [this]() {
			TestFalse(TEXT("balcony"), Views::FromName(TEXT("balcony")).IsSet());
			TestFalse(TEXT("empty"), Views::FromName(TEXT("")).IsSet());
		});
	});
}

#endif
