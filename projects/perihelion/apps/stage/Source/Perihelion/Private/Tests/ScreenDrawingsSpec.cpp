#include "Misc/AutomationTest.h"

#include "Dom/JsonObject.h"
#include "Misc/FileHelper.h"
#include "Misc/Paths.h"
#include "Serialization/JsonSerializer.h"

#include "Stage/ScreenDrawings.h"
#include "Svg/SvgBuild.h"
#include "Svg/SvgReader.h"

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

/**
 * A text as an attribute of an SVG holds it.
 */
static FString Quoted(const FString& Text)
{
	FString Written = Text.Replace(TEXT("&"), TEXT("&amp;"));
	Written.ReplaceInline(TEXT("<"), TEXT("&lt;"));
	Written.ReplaceInline(TEXT("\""), TEXT("&quot;"));

	return Written;
}

/**
 * The names the state gives for a drawing of two shapes, one with an `id` and one with an empty one.
 */
TArray<FString> NamesWith(const FString& Id)
{
	using namespace Perihelion;

	const auto Picture = SvgReader::PictureOf(FString::Printf(TEXT("<svg viewBox=\"0 0 9 9\" id=\"\"><path id=\"%s\" d=\"M1 1h3v3z\"/><path id=\"\" d=\"M5 5h3v3z\"/></svg>"), *Quoted(Id)));

	if (Picture.HasError())
	{
		AddError(FString::Printf(TEXT("\"%s\": %s"), *Id, *Picture.GetError().Message()));

		return {};
	}

	FScreenDrawings Drawings;
	Drawings.Store({TEXT("Logo"), MakeShared<const FSvgDrawing>(SvgBuild::DrawingOf(Picture.GetValue()).StealValue())});

	return Drawings.States()[0].Elements;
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
		TestTrue(TEXT("keeps none"), Drawings.Kept().IsEmpty());
		Drawings.Remove(TEXT("logo"));

		TestFalse(TEXT("no longer stored"), Drawings.IsStored(TEXT("Logo")));
		TestEqual(TEXT("one is"), Drawings.Num(), 1);
		TestEqual(TEXT("one is reported"), Drawings.States().Num(), 1);
		TestTrue(TEXT("still shown"), Drawings.Find(TEXT("Logo")) == Logo);
		Drawings.LetGo([](const FString& Name) {
			return Name.Equals(TEXT("Logo"));
		});
		TestTrue(TEXT("kept while it is named"), Drawings.Kept().Num() == 1 && Drawings.Find(TEXT("Logo")) == Logo);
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
		TestTrue(TEXT("nothing is kept beside it"), Drawings.Kept().IsEmpty());
	});

	It(TEXT("has room for a drawing under a name it holds, and for a new one until it is full, a removed one that is kept counted"), [this]() {
		FScreenDrawings Drawings;

		while (Drawings.Num() < FScreenDrawings::MostStored)
		{
			Drawings.Store({FString::Printf(TEXT("d%d"), Drawings.Num()), Of(TEXT("mark"))});
		}

		TestFalse(TEXT("one of its own"), Drawings.FirstWithoutRoom({TEXT("D0")}).IsSet());
		TestEqual(TEXT("a new one"), Drawings.FirstWithoutRoom({TEXT("D0"), TEXT("Logo")}).Get(INDEX_NONE), 1);

		Drawings.Remove(TEXT("d0"));
		TestEqual(TEXT("a new one beside a removed one"), Drawings.FirstWithoutRoom({TEXT("Logo")}).Get(INDEX_NONE), 0);
		TestFalse(TEXT("one that takes the removed one's place"), Drawings.FirstWithoutRoom({TEXT("D0")}).IsSet());

		Drawings.LetGo([](const FString&) {
			return false;
		});
		TestFalse(TEXT("a new one once the removed one is gone"), Drawings.FirstWithoutRoom({TEXT("Logo"), TEXT("LOGO")}).IsSet());
		TestEqual(TEXT("a second new one"), Drawings.FirstWithoutRoom({TEXT("Logo"), TEXT("Wave")}).Get(INDEX_NONE), 1);
	});

	It(TEXT("names every element by an id that a client can send back, and leaves out any other"), [this]() {
		// The client's own test holds what it takes to the same list.
		const FString Path = FPaths::Combine(FPaths::ProjectDir(), TEXT("Source/Perihelion/Private/Tests/ElementIds.json"));
		FString Text;
		TArray<TSharedPtr<FJsonValue>> Rows;

		if (!TestTrue(TEXT("the list is there"), FFileHelper::LoadFileToString(Text, *Path) && FJsonSerializer::Deserialize(TJsonReaderFactory<>::Create(Text), Rows)))
		{
			return;
		}

		TestTrue(TEXT("the list has rows"), Rows.Num() > 5);

		for (const TSharedPtr<FJsonValue>& Row : Rows)
		{
			const FString Id = Row->AsObject()->GetStringField(TEXT("Id"));
			const TArray<FString> Expected = Row->AsObject()->GetBoolField(TEXT("IsNamed")) ? TArray<FString>{Id} : TArray<FString>();
			const TArray<FString> Named = NamesWith(Id);
			// Compared character by character: an array compares its strings without regard to case.
			const bool bIsAsExpected = Named.Num() == Expected.Num() && (Named.IsEmpty() || Named[0].Equals(Expected[0], ESearchCase::CaseSensitive));
			TestTrue(FString::Printf(TEXT("the names with the id \"%s\" are \"%s\""), *Id, *FString::Join(Named, TEXT("\", \""))), bIsAsExpected);
		}
	});
}

#endif
