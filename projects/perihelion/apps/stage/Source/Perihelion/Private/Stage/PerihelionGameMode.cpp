#include "PerihelionGameMode.h"

APerihelionGameMode::APerihelionGameMode()
{
	DefaultPawnClass = nullptr;
}

bool APerihelionGameMode::PlayerCanRestart_Implementation(APlayerController* const /*Player*/)
{
	return false;
}
