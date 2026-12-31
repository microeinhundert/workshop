#include "Misc/AutomationTest.h"

#include "Documents/StrictJson.h"

#if WITH_DEV_AUTOMATION_TESTS

/**
 * How the text of a document of a Track is read: as strict JSON, of a size and a depth that are looked at first.
 */
BEGIN_DEFINE_SPEC(FStrictJsonSpec, "Perihelion.StrictJson", EAutomationTestFlags::ProductFilter | EAutomationTestFlags_ApplicationContextMask)

private:
/**
 * The most bytes a text of these tests has.
 */
static constexpr int32 MostBytes = 4096;

/**
 * What the reader makes of a text.
 */
static TValueOrError<TSharedRef<FJsonObject>, Perihelion::FRefusal> Reading(const FStringView Text)
{
	const FTCHARToUTF8 Written(Text.GetData(), Text.Len());

	return Perihelion::StrictJson::Read(TConstArrayView<uint8>(reinterpret_cast<const uint8*>(Written.Get()), Written.Length()), MostBytes);
}

/**
 * Tests that a text is refused for a rule, at a field where it has one.
 */
void TestRefused(const FString& Text, const TCHAR* const Rule, const TCHAR* const Field = TEXT(""))
{
	const auto Read = Reading(Text);

	if (TestTrue(FString::Printf(TEXT("%s is refused"), *Text.Left(60)), Read.HasError()))
	{
		TestTrue(FString::Printf(TEXT("%s, for %s: %s"), *Text.Left(60), Rule, *Read.GetError().Message), Read.GetError().Message.Contains(FString::Printf(TEXT("(%s)"), Rule)));
		TestEqual(FString::Printf(TEXT("%s, at"), *Text.Left(60)), Read.GetError().Field.Get(FString()), FString(Field));
	}
}

END_DEFINE_SPEC(FStrictJsonSpec)

void FStrictJsonSpec::Define()
{
	using namespace Perihelion;

	It(TEXT("reads every kind of value, with the space and the escapes that JSON has"), [this]() {
		const auto Read = Reading(TEXT(" { \"Number\" : -1.25e2 , \"Yes\":true,\r\n\t\"No\":false,\"List\":[1,[2],{\"In\":3}],\"Text\":\"\\u00e9 \\ud83d\\ude00 \\\"\\\\\\/\\n é\" } "));

		if (!TestTrue(TEXT("It is read"), Read.HasValue()))
		{
			return;
		}

		const FJsonObject& Json = *Read.GetValue();
		TestEqual(TEXT("A number"), Json.GetNumberField(TEXT("Number")), -125.0);
		TestTrue(TEXT("True"), Json.GetBoolField(TEXT("Yes")));
		TestFalse(TEXT("False"), Json.GetBoolField(TEXT("No")));
		TestEqual(TEXT("The object in the list"), Json.GetArrayField(TEXT("List"))[2]->AsObject()->GetNumberField(TEXT("In")), 3.0);
		TestTrue(TEXT("A text"), Json.GetStringField(TEXT("Text")).Equals(TEXT("\u00e9 \U0001F600 \"\\/\n \u00e9"), ESearchCase::CaseSensitive));
	});

	It(TEXT("refuses what is no JSON, and what readers take in ways of their own"), [this]() {
		for (const TCHAR* const Text : {TEXT(""), TEXT("[1]"), TEXT("{\"A\":1} 2"), TEXT("{\"A\":1,}"), TEXT("{\"A\":01}"), TEXT("{\"A\":+1}"), TEXT("{\"A\":.5}"), TEXT("{\"A\":1.}"), TEXT("{\"A\":NaN}"), TEXT("{A:1}"), TEXT("{'A':1}"),
				 TEXT("{\"A\":1 // no\n}"), TEXT("{\"A\":\"\\x\"}"), TEXT("{\"A\":\"\n\"}"), TEXT("{\"A\":\"\\u0000\"}"), TEXT("{\"A\":[1 2]}"), TEXT("{\"A\":\"no end"), TEXT("{\"A\""), TEXT("\ufeff{\"A\":1}")})
		{
			TestRefused(Text, TEXT("strict-json"));
		}

		TestRefused(TEXT("{\"A\":[1,null]}"), TEXT("strict-json"), TEXT("A[1]"));
		TestRefused(TEXT("{\"A\":1e999}"), TEXT("strict-json"), TEXT("A"));
	});

	It(TEXT("refuses bytes that are no UTF-8"), [this]() {
		const uint8 Bytes[] = {'{', '"', 'A', '"', ':', '"', 0xC3, '"', '}'};
		const auto Read = StrictJson::Read(Bytes, MostBytes);
		TestTrue(TEXT("Refused"), Read.HasError() && Read.GetError().Message.Contains(TEXT("(strict-json)")));
	});

	It(TEXT("names a key that is there twice, capitals aside, and an object that is empty, but for a framing blade"), [this]() {
		TestRefused(TEXT("{\"A\":{\"B\":1,\"b\":2}}"), TEXT("one-key-once"), TEXT("A.b"));
		TestRefused(TEXT("{\"A\":[{}]}"), TEXT("no-empty-object"), TEXT("A[0]"));
		TestTrue(TEXT("A blade that says nothing keeps its place"), Reading(TEXT("{\"Framing\":[{},{\"Angle\":1}]}")).HasValue());
	});

	It(TEXT("takes a key longer than any field's name, and more fields than any object has, for no fields, and quotes the start of a long one"), [this]() {
		const FString Longest = FString::ChrN(64, TEXT('K'));
		TestTrue(TEXT("64 characters"), Reading(FString::Printf(TEXT("{\"%s\":1}"), *Longest)).HasValue());
		TestRefused(FString::Printf(TEXT("{\"A\":{\"%sK\":[0,0]}}"), *Longest), TEXT("known-fields"), *FString::Printf(TEXT("A.%s..."), *Longest));

		/**
		 * An object of a number of fields.
		 */
		const auto Fields = [](const int32 Count) {
			FString Text;

			for (int32 Index = 0; Index < Count; ++Index)
			{
				Text += FString::Printf(TEXT("%s\"F%d\":1"), Index == 0 ? TEXT("{") : TEXT(","), Index);
			}

			return Text + TEXT("}");
		};

		TestTrue(TEXT("256 fields"), Reading(Fields(256)).HasValue());
		TestRefused(Fields(257), TEXT("known-fields"), TEXT("F256"));
	});

	It(TEXT("reads arrays and objects 32 deep and no deeper, however deep they are"), [this]() {
		/**
		 * An object that holds arrays to a depth.
		 */
		const auto Nested = [](const int32 Depth) {
			return TEXT("{\"A\":") + FString::ChrN(Depth - 1, TEXT('[')) + TEXT("1") + FString::ChrN(Depth - 1, TEXT(']')) + TEXT("}");
		};

		TestTrue(TEXT("32 deep"), Reading(Nested(32)).HasValue());
		TestRefused(Nested(33), TEXT("nesting"));
		TestRefused(TEXT("{\"A\":") + FString::ChrN(MostBytes - 10, TEXT('[')), TEXT("nesting"));
	});

	It(TEXT("looks at the size before anything else"), [this]() {
		TestRefused(FString::ChrN(MostBytes + 1, TEXT('[')), TEXT("file-size"));
	});
}

#endif
