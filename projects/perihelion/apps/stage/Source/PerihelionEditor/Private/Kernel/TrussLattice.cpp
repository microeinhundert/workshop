#include "Kernel/TrussLattice.h"

#include "Kernel/MeshAssembly.h"

namespace Perihelion::TrussLattice
{
	void Append(FMeshAssembly& Assembly, const double Width)
	{
		const int32 Bays = FMath::CeilToInt32(Width);
		const double Step = Width / Bays;

		for (const double Side : {-1.0, 1.0})
		{
			for (const double Face : {-1.0, 1.0})
			{
				Assembly.Rod(FVector(-Width / 2.0, Side * 0.26, Face * 0.28), FVector(Width / 2.0, Side * 0.26, Face * 0.28), ChordRadius, EFinish::MachinedTrim, ChordSegments);
			}

			for (int32 Bay = 0; Bay < Bays; ++Bay)
			{
				const double U = Bay * Step - Width / 2.0;
				const double H = Bay % 2 != 0 ? 0.26 : -0.26;

				Assembly.Rod(FVector(U, H, Side * 0.28), FVector(U + Step, -H, Side * 0.28), 0.019, EFinish::CoatedBody, BraceSegments);

				if (Bay % 2 == 0)
				{
					Assembly.Rod(FVector(U, Side * 0.26, -0.28), FVector(U + 0.5 * Step, Side * 0.26, 0.28), 0.017, EFinish::CoatedBody, BraceSegments);
				}

				if (Bay % 3 == 0)
				{
					Assembly.Rod(FVector(U, -0.26, Side * 0.28), FVector(U, 0.26, Side * 0.28), 0.021, EFinish::MachinedTrim, BraceSegments);
				}
			}
		}
	}
}
