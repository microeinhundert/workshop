#include "Misc/AutomationTest.h"

#include "UObject/Class.h"
#include "UObject/UnrealType.h"

#include "PerihelionStage.h"
#include "PerihelionStageState.h"

#if WITH_DEV_AUTOMATION_TESTS

BEGIN_DEFINE_SPEC(FPerihelionStageSpec, "Perihelion.PerihelionStage", EAutomationTestFlags::ProductFilter | EAutomationTestFlags_ApplicationContextMask)
END_DEFINE_SPEC(FPerihelionStageSpec)

void FPerihelionStageSpec::Define()
{
	Describe(TEXT("Remote Control surface"), [this]() {
		It(TEXT("takes each command as a public, Blueprint-callable function of one struct named Command, returning nothing"), [this]() {
			for (const TCHAR* const Name : {TEXT("SetTransport"), TEXT("Release"), TEXT("SetShow"), TEXT("SetFixtures"), TEXT("SetTrusses"), TEXT("SetLasers"), TEXT("SetView"), TEXT("NextAct")})
			{
				const UFunction* const Function = APerihelionStage::StaticClass()->FindFunctionByName(Name);

				if (!TestNotNull(Name, Function))
				{
					continue;
				}

				TestTrue(FString::Printf(TEXT("%s is callable remotely"), Name), Function->HasAllFunctionFlags(FUNC_BlueprintCallable | FUNC_Public));
				TestEqual(FString::Printf(TEXT("%s's parameters"), Name), static_cast<int32>(Function->NumParms), 1);
				TestNull(FString::Printf(TEXT("%s's return value"), Name), Function->GetReturnProperty());

				const FStructProperty* const Command = CastField<FStructProperty>(Function->FindPropertyByName(TEXT("Command")));
				TestNotNull(FString::Printf(TEXT("%s's Command struct"), Name), Command);
			}
		});

		It(TEXT("answers GetState with the stage's state, taking nothing"), [this]() {
			const UFunction* const Function = APerihelionStage::StaticClass()->FindFunctionByName(TEXT("GetState"));

			if (!TestNotNull(TEXT("GetState"), Function))
			{
				return;
			}

			TestTrue(TEXT("Callable remotely"), Function->HasAllFunctionFlags(FUNC_BlueprintCallable | FUNC_Public));
			TestEqual(TEXT("Parameters"), static_cast<int32>(Function->NumParms), 1);

			const FStructProperty* const Return = CastField<FStructProperty>(Function->GetReturnProperty());
			TestTrue(TEXT("Returns the state"), Return && Return->Struct == FPerihelionStageState::StaticStruct());
		});

		It(TEXT("lets Seconds, View and ControlSource be read and never written"), [this]() {
			for (const TCHAR* const Name : {TEXT("Seconds"), TEXT("View"), TEXT("ControlSource")})
			{
				const FProperty* const Property = APerihelionStage::StaticClass()->FindPropertyByName(Name);

				if (!TestNotNull(Name, Property))
				{
					continue;
				}

				TestTrue(FString::Printf(TEXT("%s is read-only"), Name), Property->HasAllPropertyFlags(CPF_BlueprintVisible | CPF_BlueprintReadOnly | CPF_EditConst));
#if WITH_METADATA
				// Remote Control in the editor's binary reads a private property only where it allows private access (RemoteControlModule.cpp, IsPropertyAllowed).
				TestTrue(FString::Printf(TEXT("%s is visible to Remote Control"), Name), Property->GetBoolMetaData(TEXT("AllowPrivateAccess")) || !Property->HasAnyPropertyFlags(CPF_NativeAccessSpecifierPrivate));
#endif
			}
		});

		It(TEXT("stands at one fixed object path in the stage map"), [this]() {
			TestEqual(TEXT("Object path"), APerihelionStage::ObjectPath(), FString(TEXT("/Game/Maps/Stage.Stage:PersistentLevel.PerihelionStage")));
		});
	});
}

#endif
