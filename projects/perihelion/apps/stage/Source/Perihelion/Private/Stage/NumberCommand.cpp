#include "Stage/NumberCommand.h"

namespace Perihelion
{
	namespace
	{
		/**
		 * A phaser to share, none where it has no steps.
		 */
		TSharedPtr<const FPerihelionNumberPhaser> Shared(const FPerihelionNumberPhaser& Phaser)
		{
			if (Phaser.Steps.IsEmpty())
			{
				return nullptr;
			}

			return MakeShared<const FPerihelionNumberPhaser>(Phaser);
		}
	}

	FNumberCommand::FNumberCommand(const FPerihelionNumbers& Asked) : Values(Asked.Values), bIsStepped(Asked.bIsStepped), Phaser(Shared(Asked.Phaser)), Swing(Shared(Asked.Swing))
	{
	}

	bool FNumberCommand::IsSet() const
	{
		return !Values.IsEmpty() || Phaser || Swing;
	}
}
