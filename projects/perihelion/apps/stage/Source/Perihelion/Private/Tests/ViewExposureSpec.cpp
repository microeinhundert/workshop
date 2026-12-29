#include "Misc/AutomationTest.h"

#include "EffectDevices.h"
#include "ViewExposure.h"

#if WITH_DEV_AUTOMATION_TESTS

namespace
{
	/**
	 * How close an exposure value must be, stops: a fiftieth, a third of what a viewer tells apart side by side.
	 */
	constexpr double StopTolerance = 0.02;

	/**
	 * The Views' line-ups as the design sheet has them (`projects/perihelion/docs/design-sheet/views.md#decision-18`),
	 * in `EPerihelionView`'s order: the exposure value, EV100.
	 */
	constexpr double LineUpEv100[Perihelion::ViewCount] = {5.91, 5.91, 5.91, 4.59, 4.91, 4.59, 4.91};
}

/**
 * How each View's camera is exposed, against the design sheet, a light meter and what the engine's picture can hold.
 */
BEGIN_DEFINE_SPEC(FViewExposureSpec, "Perihelion.ViewExposure", EAutomationTestFlags::ProductFilter | EAutomationTestFlags_ApplicationContextMask)
END_DEFINE_SPEC(FViewExposureSpec)

void FViewExposureSpec::Define()
{
	using namespace Perihelion;

	It(TEXT("shoots like a 60p broadcast camera at a 180-degree shutter: open for 1/120 s"), [this]() {
		TestEqual(TEXT("Frame rate"), ViewCamera::FrameRate, 60.0);
		TestEqual(TEXT("Shutter, seconds"), ViewCamera::ShutterSeconds, 1.0 / 120.0, 1e-12);
	});

	It(TEXT("gives the motion blur and the effects' streaks the shutter the exposure meters"), [this]() {
		TestEqual(TEXT("The lens's shutter angle"), FViewLens().ShutterAngle, ViewCamera::ShutterAngle);
		TestEqual(TEXT("The effects' shutter"), EffectDevices::ShutterSeconds, ViewCamera::ShutterSeconds);
	});

	It(TEXT("meters a sensitivity and an aperture as a light meter would, at 1/120 s"), [this]() {
		// log2(16 × 120) less log2(32), and log2(7.84 × 120) less log2(15).
		TestEqual(TEXT("ISO 3,200 at f/4"), FCameraExposure{.Iso = 3200.0, .Aperture = 4.0}.Ev100(), 5.907, 0.001);
		TestEqual(TEXT("ISO 1,500 at f/2.8"), FCameraExposure{.Iso = 1500.0, .Aperture = 2.8}.Ev100(), 5.971, 0.001);
	});

	It(TEXT("lines every View up for what it frames: the wall and the beams, the deck and the front rows a stop open of them, the audience another third"), [this]() {
		for (int32 View = 0; View < ViewCount; ++View)
		{
			const FCameraExposure LineUp = ViewExposure::LineUp(static_cast<EPerihelionView>(View));
			TestEqual(FString::Printf(TEXT("View %d's EV100"), View), LineUp.Ev100(), LineUpEv100[View], StopTolerance);
			TestEqual(FString::Printf(TEXT("View %d's aperture"), View), LineUp.Aperture, 4.0, 1e-9);
		}
	});

	It(TEXT("opens a camera by its iris to f/2.8 and by its gain from there, a stop of light for a stop asked"), [this]() {
		const FCameraExposure LineUp = ViewExposure::LineUp(EPerihelionView::Crane);
		const FCameraExposure OneStop = ViewExposure::Opened(EPerihelionView::Crane, 1.0);
		const FCameraExposure TwoStops = ViewExposure::Opened(EPerihelionView::Crane, 2.0);

		TestEqual(TEXT("A stop open"), LineUp.Ev100() - OneStop.Ev100(), 1.0, 1e-9);
		TestEqual(TEXT("On the iris"), OneStop.Aperture, 4.0 / UE_DOUBLE_SQRT_2, 1e-9);
		TestEqual(TEXT("At the same gain"), OneStop.Iso, LineUp.Iso, 1e-9);
		TestEqual(TEXT("Two stops open"), LineUp.Ev100() - TwoStops.Ev100(), 2.0, 1e-9);
		TestEqual(TEXT("On a lens wide open"), TwoStops.Aperture, 2.8, 1e-9);
		TestTrue(TEXT("At more gain"), TwoStops.Iso > 1.9 * LineUp.Iso);
	});

	It(TEXT("stops a camera down on its iris alone"), [this]() {
		const FCameraExposure Closed = ViewExposure::Opened(EPerihelionView::Booth, -1.0);

		TestEqual(TEXT("The aperture"), Closed.Aperture, 4.0 * UE_DOUBLE_SQRT_2, 1e-9);
		TestEqual(TEXT("The sensitivity"), Closed.Iso, ViewExposure::LineUp(EPerihelionView::Booth).Iso, 1e-9);
	});

	It(TEXT("adapts a person's View by its sensitivity, its pupil and so its depth of field as they were"), [this]() {
		for (const EPerihelionView View : {EPerihelionView::InCrowd, EPerihelionView::FrontRow})
		{
			const FCameraExposure LineUp = ViewExposure::LineUp(View);
			const FCameraExposure Adapted = ViewExposure::Opened(View, 1.0);

			TestEqual(TEXT("The aperture"), Adapted.Aperture, LineUp.Aperture, 1e-9);
			TestEqual(TEXT("The sensitivity"), Adapted.Iso, 2.0 * LineUp.Iso, 1e-6);
		}
	});

	It(TEXT("keeps the brightest lens within what the engine's picture holds at the most open exposure a View may have"), [this]() {
		// The scene colour is stored in half floats, exposed.
		constexpr double HalfFloatMost = 65504.0;

		TestTrue(TEXT("500,000 nits at the least exposure value"), ViewExposure::BrightestNits * FMath::Exp2(-ViewExposure::LeastEv100) < HalfFloatMost);
	});
}

#endif
