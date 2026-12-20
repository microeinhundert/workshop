#include "ShowParameters.h"

#include "Components/PrimitiveComponent.h"
#include "Engine/World.h"
#include "HAL/IConsoleManager.h"
#include "Materials/MaterialParameterCollection.h"
#include "Materials/MaterialParameterCollectionInstance.h"
#include "UObject/UObjectIterator.h"

#include "PerihelionShowParameters.h"
#include "StageAssets.h"

DEFINE_LOG_CATEGORY_STATIC(LogPerihelionShowParameters, Log, All);

namespace Perihelion::ShowParameters
{
	namespace
	{
		/** The fields the score's state writes: every scalar but the desk's. */
		constexpr int32 StateScalarCount = UE_ARRAY_COUNT(Scalars) - DeskScalarCount;

		/** The state's scalar fields by name, built once: a frame's write constructs no name. */
		const TStaticArray<FName, StateScalarCount>& StateScalarNames()
		{
			static const TStaticArray<FName, StateScalarCount> Names = [] {
				TStaticArray<FName, StateScalarCount> Built;

				for (int32 Index = 0; Index < StateScalarCount; ++Index)
				{
					Built[Index] = Scalars[Index];
				}

				return Built;
			}();

			return Names;
		}

		/** The state's scalar fields' values, in `Scalars`' order. */
		TStaticArray<float, StateScalarCount> StateScalarValues(const FShowState& State)
		{
			const FEffectCue& Flames = State.Effects.Flames;
			const double Values[] = {
				State.Clock.Seconds,
				State.Clock.Beat,
				State.Clock.Pulse,
				State.Clock.PhraseBeat,
				static_cast<double>(State.Clock.Act),
				State.Cue.Level,
				static_cast<double>(State.Screens.Look),
				static_cast<double>(State.Screens.Motif),
				State.Screens.MotifLevel,
				State.Screens.BackdropLevel,
				State.Effects.FlameLevel,
				Flames.bIsRunning ? Flames.Elapsed : FlameAgeWhenOut,
				State.bIsSolo ? 1.0 : 0.0,
			};
			static_assert(UE_ARRAY_COUNT(Values) == StateScalarCount, "Every field of the state is written.");

			TStaticArray<float, StateScalarCount> Converted;

			for (int32 Index = 0; Index < StateScalarCount; ++Index)
			{
				Converted[Index] = static_cast<float>(Values[Index]);
			}

			return Converted;
		}

		/** Writes the state's fields into an instance of the collection. */
		void Write(UMaterialParameterCollectionInstance& Instance, const FShowState& State)
		{
			static const FName PrimaryName = Primary;
			static const FName SecondaryName = Secondary;

			const TStaticArray<FName, StateScalarCount>& Names = StateScalarNames();
			const TStaticArray<float, StateScalarCount> Values = StateScalarValues(State);

			for (int32 Index = 0; Index < StateScalarCount; ++Index)
			{
				Instance.SetScalarParameterValue(Names[Index], Values[Index]);
			}

			Instance.SetVectorParameterValue(PrimaryName, State.Palette.Primary);
			Instance.SetVectorParameterValue(SecondaryName, State.Palette.Secondary);
		}

		/** The world's instance of the show's parameter collection, null where the Generator has not written the collection. */
		UMaterialParameterCollectionInstance* FindInstance(UWorld& World)
		{
			static const FString CollectionPath = StageAssets::ObjectPath(StageAssets::MaterialPath(StageAssets::ShowCollection));
			UMaterialParameterCollection* const Collection = LoadObject<UMaterialParameterCollection>(nullptr, *CollectionPath, nullptr, LOAD_NoWarn | LOAD_Quiet);

			return Collection ? World.GetParameterCollectionInstance(Collection) : nullptr;
		}

		/** The shader name of each look and motif. */
		TArray<TPair<FString, int32>> BuildShaderDefines()
		{
			const TPair<const TCHAR*, EScreenLook> Looks[] = {
				{TEXT("LOOK_CORONA"), EScreenLook::Corona},
				{TEXT("LOOK_HORIZON"), EScreenLook::Horizon},
				{TEXT("LOOK_RINGS"), EScreenLook::Rings},
				{TEXT("LOOK_CHEVRON"), EScreenLook::Chevron},
				{TEXT("LOOK_AMBER_STRIPES"), EScreenLook::AmberStripes},
				{TEXT("LOOK_MAGENTA_STRIPES"), EScreenLook::MagentaStripes},
			};
			const TPair<const TCHAR*, EScreenMotif> Motifs[] = {
				{TEXT("MOTIF_WIPE"), EScreenMotif::Wipe},
				{TEXT("MOTIF_DIAMOND"), EScreenMotif::Diamond},
				{TEXT("MOTIF_RIPPLE"), EScreenMotif::Ripple},
				{TEXT("MOTIF_WAVE"), EScreenMotif::Wave},
				{TEXT("MOTIF_DIAGONALS"), EScreenMotif::Diagonals},
				{TEXT("MOTIF_BOX"), EScreenMotif::Box},
			};

			TArray<TPair<FString, int32>> Defines;

			for (const TPair<const TCHAR*, EScreenLook>& Look : Looks)
			{
				Defines.Emplace(FString::Printf(TEXT("PERIHELION_%s"), Look.Key), static_cast<int32>(Look.Value));
			}

			for (const TPair<const TCHAR*, EScreenMotif>& Motif : Motifs)
			{
				Defines.Emplace(FString::Printf(TEXT("PERIHELION_%s"), Motif.Key), static_cast<int32>(Motif.Value));
			}

			return Defines;
		}
	}

	float DefaultScalar(const TCHAR* const Field)
	{
		if (FCString::Strcmp(Field, BackdropLevel) == 0)
		{
			return 1.0f;
		}

		if (FCString::Strcmp(Field, WallLevel) == 0)
		{
			return static_cast<float>(WallLevelIndoors);
		}

		return FCString::Strcmp(Field, FlameAge) == 0 ? static_cast<float>(FlameAgeWhenOut) : 0.0f;
	}

	bool PushToCollection(UWorld& World, const FShowState& State)
	{
		// A world in play holds its show parameters: the push goes through them, so the screens' light follows it.
		if (UPerihelionShowParameters* const Parameters = World.GetSubsystem<UPerihelionShowParameters>())
		{
			return Parameters->Push(State);
		}

		UMaterialParameterCollectionInstance* const Instance = FindInstance(World);

		if (!Instance)
		{
			return false;
		}

		Write(*Instance, State);

		return true;
	}

	TConstArrayView<TPair<FString, int32>> ShaderDefines()
	{
		static const TArray<TPair<FString, int32>> Defines = BuildShaderDefines();

		return Defines;
	}
}

namespace
{
	/** Whether Lumen captures the screens' light again on every frame that moves the show. */
	TAutoConsoleVariable<int32> CVarScreensLumenRecapture(TEXT("r.Perihelion.Screens.LumenRecapture"), 1,
		TEXT("1: every frame that moves the show, Lumen captures the light of the screens and edge lights again, so the hall's bounce follows their content without lag. ")
			TEXT("0: Lumen refreshes them at its own pace (r.LumenScene.SurfaceCache.CardCaptureRefreshFraction), which trails the content by seconds."),
		ECVF_Scalability);
}

bool UPerihelionShowParameters::Push(const Perihelion::FShowState& State)
{
	if (!bHasResolved)
	{
		Resolve(*GetWorld());
	}

	if (!Collection)
	{
		return false;
	}

	Perihelion::ShowParameters::Write(*Collection, State);

	const double Time = State.Clock.Seconds;

	if (Time != LastTime && CVarScreensLumenRecapture.GetValueOnGameThread() != 0)
	{
		for (UPrimitiveComponent* const Source : LightSources)
		{
			// A part the stage rebuilt leaves its old components unregistered, without a scene to tell.
			if (IsValid(Source) && Source->SceneProxy)
			{
				Source->InvalidateLumenSurfaceCache();
			}
		}
	}

	LastTime = Time;

	return true;
}

void UPerihelionShowParameters::SetWallLevel(const float Level)
{
	static const FName WallLevelName = Perihelion::ShowParameters::WallLevel;

	if (!bHasResolved)
	{
		Resolve(*GetWorld());
	}

	if (Collection)
	{
		Collection->SetScalarParameterValue(WallLevelName, FMath::Clamp(Level, 0.0f, 1.0f));
	}
}

bool UPerihelionShowParameters::DoesSupportWorldType(const EWorldType::Type WorldType) const
{
	return WorldType == EWorldType::Game || WorldType == EWorldType::PIE;
}

void UPerihelionShowParameters::Resolve(UWorld& World)
{
	bHasResolved = true;
	Collection = Perihelion::ShowParameters::FindInstance(World);

	if (!Collection)
	{
		UE_LOG(LogPerihelionShowParameters, Error, TEXT("The show's parameter collection %s is missing: run `npm run unreal:generate`. The materials keep their defaults."), Perihelion::StageAssets::ShowCollection);
	}

	LightSources.Reset();

	for (TObjectIterator<UPrimitiveComponent> It; It; ++It)
	{
		if (It->GetWorld() == &World && It->bEmissiveLightSource && It->IsRegistered())
		{
			LightSources.Add(*It);
		}
	}
}
