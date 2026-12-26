#include "Misc/AutomationTest.h"

#include "Stage/ScreenDrawings.h"

#if WITH_DEV_AUTOMATION_TESTS

/**
 * The desk's drawings by their names.
 */
BEGIN_DEFINE_SPEC(FScreenDrawingsSpec, "Perihelion.ScreenDrawings", EAutomationTestFlags_ApplicationContextMask | EAutomationTestFlags::ProductFilter)

/**
 * A drawing of one element with an `id`.
 */
static Perihelion::FScreenDrawings::FShared Of(const TCHAR* const Id)
{
	Perihelion::FSvgDrawing Drawing;
	Drawing.Names.Add({.Id = Id});

	return MakeShared<const Perihelion::FSvgDrawing>(MoveTemp(Drawing));
}

END_DEFINE_SPEC(FScreenDrawingsSpec)

void FScreenDrawingsSpec::Define()
{
	using namespace Perihelion;

	It(TEXT("finds a drawing by its name however it is written, and keeps the place it was first stored at"), [this]() {
		FScreenDrawings Drawings;
		Drawings.Store({TEXT("Logo"), Of(TEXT("old"))});
		Drawings.Store({TEXT("Wave"), Of(TEXT("crest"))});
		Drawings.Store({TEXT("LOGO"), Of(TEXT("new"))});
		const TArray<FPerihelionScreenDrawingState> States = Drawings.States();

		TestEqual(TEXT("stored"), Drawings.Num(), 2);
		TestTrue(TEXT("is stored"), Drawings.IsStored(TEXT("logo")));
		TestFalse(TEXT("another is not"), Drawings.IsStored(TEXT("Tide")));
		TestFalse(TEXT("nor found"), Drawings.Find(TEXT("Tide")).IsValid());

		if (TestEqual(TEXT("reported"), States.Num(), 2))
		{
			TestEqual(TEXT("the first"), States[0].Name, FString(TEXT("Logo")));
			TestTrue(TEXT("its elements, as stored last"), States[0].Elements == TArray<FString>{TEXT("new")});
		}
	});

	It(TEXT("keeps a removed drawing while something names it, and tells no one of it"), [this]() {
		FScreenDrawings Drawings;
		const FScreenDrawings::FShared Logo = Of(TEXT("mark"));
		Drawings.Store({TEXT("Logo"), Logo});
		Drawings.Store({TEXT("Wave"), Of(TEXT("crest"))});
		TestFalse(TEXT("keeps none"), Drawings.Keeps());
		Drawings.Remove(TEXT("logo"));

		TestFalse(TEXT("no longer stored"), Drawings.IsStored(TEXT("Logo")));
		TestEqual(TEXT("one is"), Drawings.Num(), 1);
		TestEqual(TEXT("one is reported"), Drawings.States().Num(), 1);
		TestTrue(TEXT("still shown"), Drawings.Find(TEXT("Logo")) == Logo);
		Drawings.LetGo([](const FString& Name) {
			return Name.Equals(TEXT("Logo"));
		});
		TestTrue(TEXT("kept while it is named"), Drawings.Keeps() && Drawings.Find(TEXT("Logo")) == Logo);
		Drawings.LetGo([](const FString&) {
			return false;
		});
		TestFalse(TEXT("gone once it is not"), Drawings.Find(TEXT("Logo")).IsValid());
		TestTrue(TEXT("a stored one stays, named or not"), Drawings.IsStored(TEXT("Wave")));
	});

	It(TEXT("gives a drawing stored under a removed one's name to what names it"), [this]() {
		FScreenDrawings Drawings;
		const FScreenDrawings::FShared Later = Of(TEXT("later"));
		Drawings.Store({TEXT("Logo"), Of(TEXT("mark"))});
		Drawings.Remove(TEXT("Logo"));
		Drawings.Store({TEXT("Logo"), Later});

		TestTrue(TEXT("found"), Drawings.Find(TEXT("Logo")) == Later);
		TestTrue(TEXT("stored"), Drawings.IsStored(TEXT("Logo")));
		TestEqual(TEXT("once"), Drawings.Num(), 1);
		TestFalse(TEXT("nothing is kept beside it"), Drawings.Keeps());
	});
}

#endif
