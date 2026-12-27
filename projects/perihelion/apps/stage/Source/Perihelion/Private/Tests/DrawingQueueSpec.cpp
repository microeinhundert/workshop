#include "Misc/AutomationTest.h"

#include "Stage/DrawingQueue.h"

#if WITH_DEV_AUTOMATION_TESTS

/**
 * What becomes of the commands that store drawings while those are built beside the game.
 */
BEGIN_DEFINE_SPEC(FDrawingQueueSpec, "Perihelion.ScreenDrawingQueue", EAutomationTestFlags_ApplicationContextMask | EAutomationTestFlags::ProductFilter)

private:
/**
 * An SVG of one line.
 */
static constexpr const TCHAR* Line = TEXT("<svg viewBox=\"0 0 8 8\"><path stroke=\"red\" d=\"M1 1H7\"/></svg>");

/**
 * What happened, in the order it did: a command that landed by its drawings' names, the names dropped after a minus,
 * and an answer after an equals sign.
 */
TArray<FString> Events;

/**
 * The queue.
 */
TSharedPtr<Perihelion::FDrawingQueue> Queue;

/**
 * Sends a command that stores some drawings, all of one text, and says why it is not taken.
 */
FString Send(const TArray<FString>& Names, const FString& Svg = Line)
{
	FPerihelionScreenDrawings Command;

	for (const FString& Name : Names)
	{
		FPerihelionScreenDrawing& Drawing = Command.Drawings.AddDefaulted_GetRef();
		Drawing.Name = Name;
		Drawing.Svg = Svg;
	}

	const TOptional<Perihelion::RemoteControlGuard::FRefusal> Refusal = Queue->Take(Command, [this](const Perihelion::FDrawingQueue::FOutcome& Outcome) {
		Events.Add(TEXT("=") + (Outcome.HasError() ? Outcome.GetError().Message : FString(TEXT("stored"))));
	});

	return Refusal ? Refusal->Message : FString();
}

/**
 * Waits for the drawings, lets them land and gives what happened since the last time.
 */
FString Land()
{
	Queue->Wait();
	Queue->LetLand([this](const TConstArrayView<FString> Names) {
		Events.Add(TEXT("-") + FString::Join(Names, TEXT("+")));
	});

	const FString Happened = FString::Join(Events, TEXT(" "));
	Events.Reset();

	return Happened;
}

END_DEFINE_SPEC(FDrawingQueueSpec)

void FDrawingQueueSpec::Define()
{
	using namespace Perihelion;

	BeforeEach([this]() {
		Events.Reset();
		Queue = MakeShared<FDrawingQueue>([this](const TConstArrayView<FScreenDrawings::FBuilt> Built) -> FDrawingQueue::FOutcome {
			TArray<FString> Names;

			for (const FScreenDrawings::FBuilt& Each : Built)
			{
				Names.Add(Each.Drawing ? Each.Name : FString(TEXT("nothing")));
			}

			Events.Add(FString::Join(Names, TEXT("+")));

			return Names.Contains(TEXT("Full")) ? FDrawingQueue::FOutcome(MakeError(RemoteControlGuard::FRefusal{TEXT("full"), {}})) : FDrawingQueue::FOutcome(MakeValue());
		});
	});

	AfterEach([this]() {
		Queue.Reset();
	});

	It(TEXT("lets commands land in the order they came, each answered once it has"), [this]() {
		TestEqual(TEXT("The first is taken"), Send({TEXT("A"), TEXT("B")}), FString());
		TestEqual(TEXT("The second too"), Send({TEXT("Full")}), FString());
		TestEqual(TEXT("And the third"), Send({TEXT("C")}), FString());
		TestEqual(TEXT("None is answered before it lands"), Events.Num(), 0);
		TestEqual(TEXT("They will store"), FString::Join(Queue->NamesToCome(), TEXT(" ")), FString(TEXT("A B Full C")));
		TestEqual(TEXT("What happens"), Land(), FString(TEXT("A+B =stored Full =full C =stored")));
		TestEqual(TEXT("None waits"), Queue->NamesToCome().Num(), 0);
		TestEqual(TEXT("Nothing happens again"), Land(), FString());
	});

	It(TEXT("lands no drawing of a command where one is refused, by the line and the element it lies at"), [this]() {
		FPerihelionScreenDrawings Command;
		Command.Drawings.SetNum(2);
		Command.Drawings[0] = {TEXT("Good"), Line};
		Command.Drawings[1] = {TEXT("Bad"), TEXT("<svg viewBox=\"0 0 8 8\">\n<path id=\"x\" stroke=\"red\" d=\"M1 1Q\"/></svg>")};
		TOptional<RemoteControlGuard::FRefusal> Refusal;
		Queue->Take(Command, [&Refusal](const FDrawingQueue::FOutcome& Outcome) {
			Refusal = Outcome.HasError() ? Outcome.GetError() : TOptional<RemoteControlGuard::FRefusal>();
		});
		TestEqual(TEXT("Nothing lands"), Land(), FString());

		if (TestTrue(TEXT("It is refused"), Refusal.IsSet()))
		{
			TestEqual(TEXT("The field"), Refusal->Field.Get({}), FString(TEXT("Command.Drawings[1].Svg")));
			TestTrue(FString::Printf(TEXT("\"%s\" says where"), *Refusal->Message), Refusal->Message.StartsWith(TEXT("Command.Drawings[1].Svg is refused at line 2, <path> \"x\": ")));
		}
	});

	It(TEXT("leaves a name gone that is removed after the command that stores it, and there where it is removed before"), [this]() {
		Send({TEXT("Logo"), TEXT("Wave")});
		Queue->Remove({TEXT("LOGO"), TEXT("Other")});
		TestEqual(TEXT("It is no longer to come"), FString::Join(Queue->NamesToCome(), TEXT(" ")), FString(TEXT("Wave")));
		TestEqual(TEXT("Stored, then removed"), Land(), FString(TEXT("Logo+Wave -Logo =stored")));

		Queue->Remove({TEXT("Logo")});
		Send({TEXT("Logo")});
		TestEqual(TEXT("Removed, then stored"), Land(), FString(TEXT("Logo =stored")));

		Send({TEXT("Logo")});
		Queue->Remove({TEXT("Logo")});
		Send({TEXT("Logo")});
		TestEqual(TEXT("Removed between two"), Land(), FString(TEXT("Logo -Logo =stored Logo =stored")));

		Send({TEXT("Full")});
		Queue->Remove({TEXT("Full")});
		TestEqual(TEXT("One that is refused leaves nothing to remove"), Land(), FString(TEXT("Full =full")));
	});

	It(TEXT("takes four commands, six drawings and the text of four at once, and says to wait where one is more"), [this]() {
		for (const TCHAR* const Name : {TEXT("A"), TEXT("B"), TEXT("C"), TEXT("D")})
		{
			TestEqual(TEXT("One of four commands"), Send({Name}), FString());
		}

		TestTrue(TEXT("A fifth is refused"), Send({TEXT("E")}).Contains(TEXT("wait for their answers")));
		TestEqual(TEXT("And never answered later"), Land(), FString(TEXT("A =stored B =stored C =stored D =stored")));
		TestEqual(TEXT("It is taken then"), Send({TEXT("A"), TEXT("B"), TEXT("C"), TEXT("D")}), FString());
		TestFalse(TEXT("Seven drawings are too many"), Send({TEXT("E"), TEXT("F"), TEXT("G")}).IsEmpty());
		TestEqual(TEXT("Six are not"), Send({TEXT("E"), TEXT("F")}), FString());
		Land();

		const FString Longest = FString::ChrN(SvgLimits::Characters, TEXT(' '));
		TestEqual(TEXT("Two of the longest texts"), Send({TEXT("A"), TEXT("B")}, Longest), FString());
		TestEqual(TEXT("And two more"), Send({TEXT("C"), TEXT("D")}, Longest), FString());
		TestFalse(TEXT("Not a character more"), Send({TEXT("E")}, TEXT("<")).IsEmpty());
	});

	It(TEXT("gives up a drawing in the midst of its making as it ends"), [this]() {
		FString Path = TEXT("M1 1");

		// Edges that lie on each other, which take long to be told apart.
		for (int32 Index = 0; Index < 8000; ++Index)
		{
			Path += TEXT("H9H1");
		}

		FPerihelionScreenDrawings Command;
		Command.Drawings.Add({TEXT("A"), FString::Printf(TEXT("<svg viewBox=\"0 0 10 10\"><path d=\"%s\"/></svg>"), *Path)});
		const std::atomic<bool> bIsGivenUp = false;
		double Start = FPlatformTime::Seconds();
		FDrawingQueue::Build(Command, bIsGivenUp);
		const double Whole = FPlatformTime::Seconds() - Start;
		Send({TEXT("A")}, Command.Drawings[0].Svg);
		FPlatformProcess::Sleep(static_cast<float>(0.25 * Whole));
		Start = FPlatformTime::Seconds();
		Queue.Reset();
		const double Waited = FPlatformTime::Seconds() - Start;
		TestTrue(FString::Printf(TEXT("the stage's end waits %.1f ms for a drawing that takes %.1f ms"), 1000.0 * Waited, 1000.0 * Whole), Waited < 0.25 * Whole);
	});

	It(TEXT("answers what still waits as it ends, and lands nothing"), [this]() {
		Send({TEXT("A")});
		Send({TEXT("B")});
		Queue.Reset();
		const FString Ended = TEXT("=The stage ended before the drawings were stored.");
		TestEqual(TEXT("What happens"), FString::Join(Events, TEXT(" ")), Ended + TEXT(" ") + Ended);
	});
}

#endif
