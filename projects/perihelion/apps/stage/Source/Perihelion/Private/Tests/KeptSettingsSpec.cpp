#include "Misc/AutomationTest.h"

#include "HAL/FileManager.h"
#include "Misc/ConfigCacheIni.h"
#include "Misc/Paths.h"

#include "Stage/KeptSettings.h"

#if WITH_DEV_AUTOMATION_TESTS

/**
 * What a viewer chose, from one session to the next. The file is the spec's own: the viewer's stays as it is.
 */
BEGIN_DEFINE_SPEC(FKeptSettingsSpec, "Perihelion.KeptSettings", EAutomationTestFlags::ProductFilter | EAutomationTestFlags_ApplicationContextMask)
END_DEFINE_SPEC(FKeptSettingsSpec)

void FKeptSettingsSpec::Define()
{
	It(TEXT("keeps softened flashes, and flashes again after them, for the session after"), [this]() {
		// The engine keeps a file it has read under this form of its path, and lets it go by no other.
		const FString File = FConfigCacheIni::NormalizeConfigIniPath(FPaths::ProjectSavedDir() / TEXT("KeptSettingsSpec/GameUserSettings.ini"));
		IFileManager::Get().Delete(*File);

		for (const bool bAreSoftened : {true, false})
		{
			UPerihelionKeptSettings* const Session = NewObject<UPerihelionKeptSettings>();
			Session->bAreFlashesSoftened = bAreSoftened;
			Session->SaveConfig(CPF_Config, *File, GConfig, false);

			UPerihelionKeptSettings* const Next = NewObject<UPerihelionKeptSettings>();
			Next->bAreFlashesSoftened = !bAreSoftened;
			Next->LoadConfig(nullptr, *File);
			// The engine takes a file it has only read for one it must not write.
			GConfig->UnloadFile(File);
			TestEqual(bAreSoftened ? TEXT("Softened") : TEXT("Flashing"), Next->bAreFlashesSoftened, bAreSoftened);
		}

		IFileManager::Get().DeleteDirectory(*FPaths::GetPath(File), false, true);
	});
}

#endif
