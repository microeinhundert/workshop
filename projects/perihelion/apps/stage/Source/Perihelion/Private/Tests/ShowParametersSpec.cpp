#include "Misc/AutomationTest.h"

#include "Algo/Find.h"
#include "Engine/World.h"
#include "Internationalization/Regex.h"
#include "Materials/MaterialParameterCollection.h"
#include "Materials/MaterialParameterCollectionInstance.h"
#include "Misc/FileHelper.h"
#include "Misc/Paths.h"

#include "ShowFrame.h"
#include "ShowParameters.h"
#include "StageAssets.h"
#include "StageHaze.h"

#if WITH_DEV_AUTOMATION_TESTS

BEGIN_DEFINE_SPEC(FShowParametersSpec, "Perihelion.ShowParameters", EAutomationTestFlags::ProductFilter | EAutomationTestFlags_ApplicationContextMask)
END_DEFINE_SPEC(FShowParametersSpec)

namespace
{
	/**
	 * The header's fields, scalars then vectors.
	 */
	TArray<FString> HeaderFields()
	{
		TArray<FString> Fields;

		for (const Perihelion::ShowParameters::FScalarField& Field : Perihelion::ShowParameters::Scalars)
		{
			Fields.Add(Field.Name);
		}

		for (const TCHAR* const Field : Perihelion::ShowParameters::Vectors)
		{
			Fields.Add(Field);
		}

		return Fields;
	}

	/**
	 * Every name the pattern's first group captures in a text, in order.
	 */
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

	/**
	 * The text between a marker and the first closing character after it, or nothing where the marker is missing.
	 */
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

	Describe(TEXT("Push"), [this]() {
		It(TEXT("names no act once the show is over or where the acts are a loaded Score's own, so the canopy has no act's tint"), [this]() {
			const UMaterialParameterCollection* const Collection = ShowParameters::FindCollection();

			if (!TestNotNull(TEXT("The collection (run `npm run unreal:generate`)"), Collection))
			{
				return;
			}

			UWorld* const World = UWorld::CreateWorld(EWorldType::Game, false, TEXT("ShowParametersSpec"));
			UMaterialParameterCollectionInstance* const Written = World->GetParameterCollectionInstance(Collection);

			/**
			 * The act that is written for a state.
			 */
			const auto ActOf = [this, Written](const FShowState& State) {
				FShowFrame Frame;
				Frame.Show = State;
				ShowParameters::Push(*Written, Frame);
				float Act = 0.0f;
				TestTrue(TEXT("The act is there"), Written->GetScalarParameterValue(ShowParameters::Act, Act));

				return Act;
			};

			FShowState Playing;
			Playing.Clock.Act = 4;
			FShowState Over = Playing;
			Over.bIsOver = true;
			FShowState Loaded = Playing;
			Loaded.bHasOwnActs = true;
			TestEqual(TEXT("Act, in the show"), ActOf(Playing), 4.0f);
			TestEqual(TEXT("Act, over"), ActOf(Over), static_cast<float>(ShowParameters::NoAct));
			TestEqual(TEXT("Act, of a loaded Score"), ActOf(Loaded), static_cast<float>(ShowParameters::NoAct));

			World->DestroyWorld(false);
		});
	});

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
				const FString Name = Parameter.ParameterName.ToString();
				const ShowParameters::FScalarField* const Field = Algo::FindByPredicate(ShowParameters::Scalars, [&Name](const ShowParameters::FScalarField& Scalar) {
					return Name == Scalar.Name;
				});

				Parameters.Add(Name);

				if (TestNotNull(*FString::Printf(TEXT("%s is a field of ShowParameters"), *Name), Field))
				{
					TestEqual(*FString::Printf(TEXT("%s's default"), *Name), Parameter.DefaultValue, Field->Default);
				}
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

	Describe(TEXT("The scalars' defaults"), [this]() {
		It(TEXT("start with the flames out and no kick"), [this]() {
			TestEqual(TEXT("Flame age"), ShowParameters::ScalarOf(ShowParameters::EShowScalar::FlameAge).Default, -1.0f);
			TestEqual(TEXT("Pulse"), ShowParameters::ScalarOf(ShowParameters::EShowScalar::Pulse).Default, 0.0f);
		});

		It(TEXT("leave the haze's densities as they are to the last bit, for the shafts and the lasers that take them times the haze's share"), [this]() {
			const float Share = ShowParameters::ScalarOf(ShowParameters::EShowScalar::Haze).Default;
			const FLinearColor Taken = StageHaze::Densities * Share;
			const float Extinction = static_cast<float>(StageHaze::BeamExtinction);

			// Compared without a tolerance: the same bits, not nearly the same number.
			TestTrue(TEXT("Densities"), Taken.R == StageHaze::Densities.R && Taken.G == StageHaze::Densities.G && Taken.B == StageHaze::Densities.B);
			TestTrue(TEXT("Beam extinction"), Extinction * Share == Extinction);
			TestTrue(TEXT("The console's own share"), StageHaze::Share() == 1.0);
		});
	});
}

#endif
