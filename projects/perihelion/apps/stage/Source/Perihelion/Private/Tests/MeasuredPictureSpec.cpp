#include "Misc/AutomationTest.h"

#include "Async/ParallelFor.h"

#include "Score/ScoreSteps.h"
#include "Stage/MeasuredPicture.h"
#include "Stage/Programmer.h"
#include "Stage/ShowSteps.h"
#include "Tests/ScoreExamples.h"

#if WITH_DEV_AUTOMATION_TESTS

/**
 * The light of the screens as it was measured last, which whoever asks for frames keeps.
 */
BEGIN_DEFINE_SPEC(FMeasuredPictureSpec, "Perihelion.MeasuredPicture", EAutomationTestFlags::ProductFilter | EAutomationTestFlags_ApplicationContextMask)

/**
 * The command that shows a stack of so many layers of turning tunnels
 * on every second LED panel, each layer laid six times where it echoes.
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

	It(TEXT("is one number for one frame, whichever frames are asked for in between"), [this]() {
		const FShowFrame Rings = Score::RigFrom(Score::StateAt(32.0));
		FShowFrame Sunk = Rings;
		Sunk.Show.Screens.MotifLevel = 1.0;
		FShowFrame Later = Rings;
		Later.Show.Clock.Beat += 0.5;
		FShowFrame Held = Rings;
		Held.ScreenUses = {{.Layers = {{.Generator = EScreenGenerator::Gradient, .Palette = {FLinearColor::Red}}}, .Panels = {{.Panel = 0}}, .LaidOn = {0}}};
		FMeasuredPicture Measured;
		const FPanelsLight First = Measured.Of(Rings);

		for (const FShowFrame& Other : {Sunk, Later, Held})
		{
			const FPanelsLight Between = Measured.Of(Other);
			TestTrue(TEXT("Another frame's own light"), Between != First);
			TestTrue(TEXT("The first frame's light again"), Measured.Of(Rings) == First);
			TestTrue(TEXT("The other's again"), Measured.Of(Other) == Between);
		}
	});

	It(TEXT("never answers with the light of one loaded Score for another that shows something else"), [this]() {
		/**
		 * A frame of a Score whose one Clip shows a still gradient of this red on every panel.
		 */
		const auto FrameIn = [](const double Red) {
			const FString Clip = ScoreExamples::ClipOf(TEXT("only"), 0.0, 32.0, 0.0, 0.0, FString::Printf(TEXT(R"("Crossing":"Cut","Entries":[{"Layers":[{"Name":"Only","Generator":"Gradient","Beats":{"Beats":0},"Palette":[{"R":%f,"G":0.2,"B":0}]}]}])"), Red));

			return ScoreExamples::FrameAtBeat(*ScoreExamples::LoadLanes({ScoreExamples::LaneOf(TEXT("\"Screens\",\"Surfaces\":\"All\""), TEXT("only"), {Clip})}), 8.0);
		};

		FMeasuredPicture Measured;
		const FPanelsLight First = Measured.Of(FrameIn(1.0));
		TestTrue(TEXT("It has light"), First.Mean().R > 0.0f);
		TestTrue(TEXT("The same in another Score"), Measured.Of(FrameIn(1.0)) == First);

		const FShowFrame Changed = FrameIn(0.5);
		const FPanelsLight Then = Measured.Of(Changed);
		TestTrue(TEXT("Another picture's own"), Then != First && Then == FMeasuredPicture().Of(Changed));
	});

	It(TEXT("lights a frame nothing is held in as the score does"), [this]() {
		const FProgrammer Programmer;
		FMeasuredPicture Measured;
		int32 Alike = 0;

		// The opening, a crossing of two acts, the drop, and the last act on its way into the first.
		for (const double Seconds : {2.0, 14.5, 47.0, 89.5})
		{
			FShowFrame Frame = Programmer.FrameUnderHeads(Programmer.StateOver(Score::StateAt(Seconds), 1.0), FDeviceSeconds(Seconds), 0.0);
			Programmer.LayHeadsAndScreens(Frame, Measured);
			Alike += Frame.Picture == Score::FrameAt(Seconds).Picture ? 1 : 0;
		}

		TestEqual(TEXT("Moments alike to the bit"), Alike, 4);
	});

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
			Programmer.Program(FPerihelionFixtures{{Head}}, Score::RigFrom(Score::StateAt(0.0)).Fixtures);

			/**
			 * The frame of a step, its light kept in a memory.
			 */
			const auto FrameAt = [&Programmer, First](const int32 Step, FMeasuredPicture& Measured) {
				const double Seconds = ShowSteps::MomentOf(First + Step);
				FShowFrame Frame = Programmer.FrameUnderHeads(Programmer.StateOver(Score::StateAt(Seconds), 1.0), FDeviceSeconds(Seconds), 0.0);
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
