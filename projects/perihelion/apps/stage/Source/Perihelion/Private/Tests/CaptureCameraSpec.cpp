#include "Misc/AutomationTest.h"

#include "Capture/CaptureCamera.h"
#include "StageSpace.h"

#if WITH_DEV_AUTOMATION_TESTS

/**
 * The camera a capture places by hand: what the command line's switches make of it, and where it then stands.
 */
BEGIN_DEFINE_SPEC(FCaptureCameraSpec, "Perihelion.CaptureCamera", EAutomationTestFlags::ProductFilter | EAutomationTestFlags_ApplicationContextMask)
END_DEFINE_SPEC(FCaptureCameraSpec)

void FCaptureCameraSpec::Define()
{
	using namespace Perihelion;

	Describe(TEXT("Parse"), [this]() {
		It(TEXT("reads the camera's place, its target in stage-plan metres and the focal length a capture passes"), [this]() {
			const TValueOrError<TOptional<FCaptureCamera>, FString> Parsed = FCaptureCamera::Parse(TEXT("Perihelion.uproject -game -PerihelionCamera=7.6,2.1,2.8 -PerihelionTarget=-1,1.5,0.25 -PerihelionFocalLength=85 -AgentMode"));

			if (!TestTrue(TEXT("Reads a camera"), Parsed.HasValue() && Parsed.GetValue().IsSet()))
			{
				return;
			}

			const FCaptureCamera& Camera = *Parsed.GetValue();
			TestEqual(TEXT("Position"), Camera.Position, FVector(7.6, 2.1, 2.8), 1e-9);
			TestEqual(TEXT("Target"), Camera.Target, FVector(-1.0, 1.5, 0.25), 1e-9);
			TestEqual(TEXT("Focal length"), Camera.FocalLength, 85.0);
		});

		It(TEXT("takes a 50 mm lens where the capture names none"), [this]() {
			const TValueOrError<TOptional<FCaptureCamera>, FString> Parsed = FCaptureCamera::Parse(TEXT("-PerihelionCamera=0,2,10 -PerihelionTarget=0,1.5,0"));

			TestEqual(TEXT("Focal length"), Parsed.HasValue() && Parsed.GetValue().IsSet() ? Parsed.GetValue()->FocalLength : 0.0, 50.0);
		});

		It(TEXT("leaves the Views their camera on a command line without the switches"), [this]() {
			const TValueOrError<TOptional<FCaptureCamera>, FString> Parsed = FCaptureCamera::Parse(TEXT("Perihelion.uproject -game -PerihelionView=Crane"));

			TestTrue(TEXT("Reads no camera"), Parsed.HasValue() && !Parsed.GetValue().IsSet());
		});

		It(TEXT("fails, naming the switch, for a camera without a target, a point it cannot read or a lens no camera has"), [this]() {
			for (const TCHAR* const CommandLine : {TEXT("-PerihelionCamera=0,2,10"), TEXT("-PerihelionCamera=0,2 -PerihelionTarget=0,1.5,0"), TEXT("-PerihelionCamera=0,2,10 -PerihelionTarget=0,1.5,0 -PerihelionFocalLength=-3")})
			{
				const TValueOrError<TOptional<FCaptureCamera>, FString> Parsed = FCaptureCamera::Parse(CommandLine);

				TestTrue(FString::Printf(TEXT("Fails on %s"), CommandLine), Parsed.HasError() && Parsed.GetError().Contains(TEXT("-Perihelion")));
			}
		});

		It(TEXT("fails for a camera standing on its target"), [this]() {
			TestTrue(TEXT("Fails"), FCaptureCamera::Parse(TEXT("-PerihelionCamera=1,2,3 -PerihelionTarget=1,2,3")).HasError());
		});
	});

	Describe(TEXT("Placement"), [this]() {
		It(TEXT("stands the camera at its place in Unreal's world and points it at the target, level"), [this]() {
			const FCaptureCamera Camera{.Position = FVector(7.6, 2.1, 2.8), .Target = FVector(-1.0, 1.5, 0.25), .FocalLength = 50.0};

			const FTransform Placement = Camera.Placement();

			TestEqual(TEXT("Location"), Placement.GetLocation(), StageSpace::Position(Camera.Position), 0.01);
			TestEqual(TEXT("Forward"), Placement.GetRotation().GetForwardVector(), StageSpace::Direction(Camera.Target - Camera.Position).GetSafeNormal(), 1e-6);
			TestEqual(TEXT("Roll"), Placement.Rotator().Roll, 0.0, 0.01);
		});

		It(TEXT("looks straight down at a target below the camera, its top toward the audience"), [this]() {
			const FCaptureCamera Camera{.Position = FVector(0.5, 4.0, 2.0), .Target = FVector(0.5, 1.47, 2.0), .FocalLength = 24.0};

			const FQuat Rotation = Camera.Placement().GetRotation();

			TestEqual(TEXT("Forward"), Rotation.GetForwardVector(), StageSpace::Direction(FVector(0.0, -1.0, 0.0)), 1e-6);
			TestEqual(TEXT("Up"), Rotation.GetUpVector(), StageSpace::Direction(FVector(0.0, 0.0, 1.0)), 1e-6);
		});

		It(TEXT("focuses at the target's distance, in centimetres"), [this]() {
			const FCaptureCamera Camera{.Position = FVector(0.0, 2.0, 10.0), .Target = FVector(0.0, 2.0, 7.0), .FocalLength = 50.0};

			TestEqual(TEXT("Focus distance"), Camera.FocusDistance(), 300.0, 1e-6);
		});
	});
}

#endif
