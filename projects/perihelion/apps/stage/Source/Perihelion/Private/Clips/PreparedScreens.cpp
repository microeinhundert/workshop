#include "Clips/PreparedScreens.h"

#include "Algo/AnyOf.h"

namespace Perihelion
{
	FPreparedScreens::FPreparedScreens(TArray<FPreparedPicture> InPictures)
	{
		for (FPreparedPicture& Picture : InPictures)
		{
			for (FPreparedPicture& Before : Laid)
			{
				Before.Laid.Panels.RemoveAll([&Picture](const FScreenUsePanel& Panel) {
					return Picture.Laid.Covers(Panel.Panel);
				});
			}

			Laid.Add(MoveTemp(Picture));
		}
	}

	TConstArrayView<FPreparedPicture> FPreparedScreens::Pictures() const
	{
		return Laid;
	}

	bool FPreparedScreens::Covers(const int32 Panel) const
	{
		return Algo::AnyOf(Laid, [Panel](const FPreparedPicture& Picture) {
			return Picture.Laid.Covers(Panel);
		});
	}
}
