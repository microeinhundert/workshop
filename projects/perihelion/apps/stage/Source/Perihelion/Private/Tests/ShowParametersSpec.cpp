#include "Misc/AutomationTest.h"

#include "Internationalization/Regex.h"
#include "Materials/MaterialParameterCollection.h"
#include "Misc/FileHelper.h"
#include "Misc/Paths.h"

#include "ShowParameters.h"
#include "StageAssets.h"

#if WITH_DEV_AUTOMATION_TESTS

BEGIN_DEFINE_SPEC(FShowParametersSpec, "Perihelion.ShowParameters", EAutomationTestFlags::ProductFilter | EAutomationTestFlags_ApplicationContextMask)
END_DEFINE_SPEC(FShowParametersSpec)

namespace
{
	/** The header's fields, scalars then vectors. */
	TArray<FString> HeaderFields()
	{
		TArray<FString> Fields;

		for (const TCHAR* const Field : Perihelion::ShowParameters::Scalars)
		{
			Fields.Add(Field);
		}

		for (const TCHAR* const Field : Perihelion::ShowParameters::Vectors)
		{
			Fields.Add(Field);
		}

		return Fields;
	}

	/** Every name the pattern's first group captures in a text, in order. */
	TArray<FString> Captures(const FString& Text, const TCHAR* const Pattern)
	{
		TArray<FString> Names;
		FRegexMatcher Matcher(FRegexPattern(Pattern), Text);

		while (Matcher.FindNext())
		{
			Names.Add(Matcher.GetCaptureGroup(1));
		}

		return Names;
	}

	/** The text between a marker and the first closing character after it, or nothing where the marker is missing. */
	FString Section(const FString& Text, const TCHAR* const Marker, const TCHAR* const Closing)
	{
		const int32 Start = Text.Find(Marker);

		if (Start == INDEX_NONE)
		{
			return FString();
		}

		const int32 End = Text.Find(Closing, ESearchCase::CaseSensitive, ESearchDir::FromStart, Start);

		return Text.Mid(Start, End == INDEX_NONE ? MAX_int32 : End - Start);
	}
}

void FShowParametersSpec::Define()
{
	using namespace Perihelion;

	Describe(TEXT("Fields"), [this]() {
		It(TEXT("are the parameters the Generator writes into the show's collection, in its order"), [this]() {
			const FString Path = StageAssets::ObjectPath(StageAssets::MaterialPath(StageAssets::ShowCollection));
			const UMaterialParameterCollection* const Collection = LoadObject<UMaterialParameterCollection>(nullptr, *Path, nullptr, LOAD_NoWarn | LOAD_Quiet);

			if (!TestNotNull(*FString::Printf(TEXT("The collection %s (run `npm run unreal:generate`)"), *Path), Collection))
			{
				return;
			}

			TArray<FString> Parameters;

			for (const FCollectionScalarParameter& Parameter : Collection->ScalarParameters)
			{
				Parameters.Add(Parameter.ParameterName.ToString());
				TestEqual(*FString::Printf(TEXT("%s's default"), *Parameter.ParameterName.ToString()), Parameter.DefaultValue, ShowParameters::DefaultScalar(*Parameter.ParameterName.ToString()));
			}

			for (const FCollectionVectorParameter& Parameter : Collection->VectorParameters)
			{
				Parameters.Add(Parameter.ParameterName.ToString());
			}

			TestEqual(TEXT("Collection's parameters"), FString::Join(Parameters, TEXT(", ")), FString::Join(HeaderFields(), TEXT(", ")));
		});

		It(TEXT("are the fields ShowState.ush declares and gathers, in their order"), [this]() {
			const FString Path = FPaths::Combine(FPaths::ProjectDir(), TEXT("Shaders/ShowState.ush"));
			FString Shader;

			if (!TestTrue(*FString::Printf(TEXT("Read %s"), *Path), FFileHelper::LoadFileToString(Shader, *Path)))
			{
				return;
			}

			const FString Expected = FString::Join(HeaderFields(), TEXT(", "));
			const TArray<FString> Members = Captures(Section(Shader, TEXT("struct FPerihelionShow"), TEXT("};")), TEXT("float[34]?\\s+(\\w+)\\s*;"));
			const TArray<FString> Arguments = Captures(Section(Shader, TEXT("PerihelionMakeShow("), TEXT(")")), TEXT("float[34]?\\s+(\\w+)\\s*[,)]?"));

			TestEqual(TEXT("FPerihelionShow's members"), FString::Join(Members, TEXT(", ")), Expected);
			TestEqual(TEXT("PerihelionMakeShow's arguments"), FString::Join(Arguments, TEXT(", ")), Expected);
		});
	});

	Describe(TEXT("DefaultScalar"), [this]() {
		It(TEXT("starts the backdrop at full and the flames out"), [this]() {
			TestEqual(TEXT("Backdrop level"), ShowParameters::DefaultScalar(ShowParameters::BackdropLevel), 1.0f);
			TestEqual(TEXT("Flame age"), ShowParameters::DefaultScalar(ShowParameters::FlameAge), -1.0f);
			TestEqual(TEXT("Pulse"), ShowParameters::DefaultScalar(ShowParameters::Pulse), 0.0f);
		});
	});
}

#endif
