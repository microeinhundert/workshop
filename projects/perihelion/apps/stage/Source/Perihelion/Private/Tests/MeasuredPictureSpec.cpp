#include "Misc/AutomationTest.h"

#include "Async/ParallelFor.h"

#include "Stage/MeasuredPicture.h"
#include "Stage/Programmer.h"
#include "Stage/ShowSteps.h"

#if WITH_DEV_AUTOMATION_TESTS

/**
 * The light of the held pictures as it was measured last, which whoever asks for frames keeps.
 */
BEGIN_DEFINE_SPEC(FMeasuredPictureSpec, "Perihelion.MeasuredPicture", EAutomationTestFlags::ProductFilter | EAutomationTestFlags_ApplicationContextMask)

/**
 * The command that shows a stack of so many layers of turning tunnels on every second LED panel, each layer laid six
 * times where it echoes.
 */
static FPerihelionScreens StackOf(const int32 LayerCount, const bool bDoesEcho)
{
	FPerihelionScreenUse Use;
	Use.Selection.Every = 2;

	for (int32 Index = 0; Index < LayerCount; ++Index)
	{
		FPerihelionScreenLayer& Layer = Use.Layers.AddDefaulted_GetRef();
		Layer.Name = FString::Printf(TEXT("Layer %d"), Index);
		Layer.Generator = EPerihelionScreenGenerator::Tunnel;
		Layer.Beats = 4.0 + Index;
		Layer.Palette = {FPerihelionColor::Following(TEXT("Key"))};

		if (bDoesEcho)
		{
			FPerihelionScreenEffect& Echo = Layer.Effects.AddDefaulted_GetRef();
			Echo.Kind = EPerihelionScreenEffectKind::Echo;
			Echo.Count = FPerihelionCounts::Hard(6);
		}
	}

	return {{Use}};
}

END_DEFINE_SPEC(FMeasuredPictureSpec)

void FMeasuredPictureSpec::Define()
{
	using namespace Perihelion;

	It(TEXT("lights frames laid at once as frames laid one after another"), [this]() {
		// A run-up over the change of an act, whose looks cross.
		constexpr int32 StepCount = 200;
		const int32 First = ShowSteps::Nearest(13.0);

		for (const FPerihelionScreens& Command : {StackOf(1, false), StackOf(4, true)})
		{
			FProgrammer Programmer;
			Programmer.Program(Command, 0.0);
			FPerihelionFixture Head;
			Head.Id = 1;
			Head.Parameters.Dimmer = FPerihelionNumbers::Hard(0.5);
			Programmer.Program(FPerihelionFixtures{{Head}});

			/**
			 * The frame of a step, its light kept in a memory.
			 */
			const auto FrameAt = [&Programmer, First](const int32 Step, FMeasuredPicture& Measured) {
				const double Seconds = ShowSteps::Wrapped(ShowSteps::MomentOf(First + Step));
				FShowFrame Frame = Programmer.FrameUnderHeads(Programmer.StateAt(Seconds, 1.0), Seconds, 0.0);
				Programmer.LayHeadsAndScreens(Frame, Measured);

				return Frame;
			};

			TArray<FShowFrame> AtOnce;
			AtOnce.SetNum(StepCount);
			TArray<FMeasuredPicture> Kept;
			Kept.SetNum(StepCount);
			ParallelFor(StepCount, [&AtOnce, &Kept, &FrameAt](const int32 Step) {
				AtOnce[Step] = FrameAt(Step, Kept[Step]);
			});

			FMeasuredPicture Last;
			int32 Alike = 0;

			for (int32 Step = 0; Step < StepCount; ++Step)
			{
				const FShowFrame Alone = FrameAt(Step, Last);
				Alike += Alone.Picture == AtOnce[Step].Picture && Alone.ScreenUses == AtOnce[Step].ScreenUses && Alone.Fixtures == AtOnce[Step].Fixtures ? 1 : 0;
			}

			TestEqual(TEXT("Steps alike to the bit"), Alike, StepCount);
			TestTrue(TEXT("The light moves"), AtOnce[0].Picture != AtOnce.Last().Picture);
		}
	});
}

#endif
