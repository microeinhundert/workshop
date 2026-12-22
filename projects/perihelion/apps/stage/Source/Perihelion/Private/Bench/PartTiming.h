#pragma once

#include "ProfilingDebugging/CsvProfiler.h"

/**
 * The game-thread time each part of the light, air, effects and image spends applying a frame, as columns of a CSV
 * profile (`csvprofile start`) under `PerihelionParts/`.
 */
CSV_DECLARE_CATEGORY_EXTERN(PerihelionParts);
