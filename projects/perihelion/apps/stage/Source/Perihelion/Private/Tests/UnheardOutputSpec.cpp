#include "Misc/AutomationTest.h"

#include "AudioDevice.h"

#include "HallSound/UnheardOutput.h"
#include "Tests/RenderedSound.h"

#if WITH_DEV_AUTOMATION_TESTS && WITH_EDITOR

/**
 * The output of a run that nobody hears.
 */
BEGIN_DEFINE_SPEC(FUnheardOutputSpec, "Perihelion.UnheardOutput", EAutomationTestFlags::ProductFilter | EAutomationTestFlags_ApplicationContextMask)
END_DEFINE_SPEC(FUnheardOutputSpec)

void FUnheardOutputSpec::Define()
{
	using namespace Perihelion;

	It(TEXT("moves on by the time that passed, however long a picture took"), [this]() {
		// A block of the device, which it renders whole.
		constexpr double Block = static_cast<double>(FRenderedSound::BlockFrames) / FRenderedSound::SampleRate;
		const FRenderedSound Rendered;
		FUnheardOutput Output(Rendered.Device());
		Output.RenderUntil(100.0);
		const double Start = Rendered.Device().GetAudioClock();

		Output.RenderUntil(100.02);
		TestEqual(TEXT("After a short picture, seconds"), Rendered.Device().GetAudioClock() - Start, 0.02, Block);

		Output.RenderUntil(100.17);
		TestEqual(TEXT("After a long one, seconds"), Rendered.Device().GetAudioClock() - Start, 0.17, Block);
	});

	It(TEXT("leaves a device alone that renders for a check or a capture"), [this]() {
		const FRenderedSound Rendered;

		TestFalse(TEXT("Is kept in time"), FUnheardOutput::Of(Rendered.Device()).IsValid());
	});
}

#endif
