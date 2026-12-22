#pragma once

#include "CoreMinimal.h"

class IConsoleVariable;

/**
 * A console variable of the renderer that the effects hold at a value of their own for some frames and then give back
 * as they found it.
 *
 * It is written at a priority below every setting a person makes for a run (`--set` of a capture, the command line, the
 * console, a bench's variant), so theirs stands, whether it was made before or while the value is held.
 */
class FHeldSetting
{
public:
	/**
	 * A variable by its name, and the value it is held at.
	 */
	FHeldSetting(const TCHAR* InName, float InValue);

	/**
	 * Holds the variable at its value, and answers whether it is: a setting made for the run stays as it is.
	 */
	bool Hold();

	/**
	 * Gives the variable back as it was found, where it is held and no setting for the run has replaced the value.
	 */
	void Release();

	/**
	 * The variable, null where the engine has none of its name.
	 */
	IConsoleVariable* Variable() const;

	/**
	 * Whether whoever runs this game chose the variable: at the console, as a bench's variant does, or on the command
	 * line, as a capture's `--set` does.
	 */
	bool IsChosenForRun() const;

	/**
	 * The variable's name.
	 */
	const TCHAR* GetName() const;

private:
	/**
	 * The variable's name.
	 */
	const TCHAR* Name;

	/**
	 * The value the variable is held at.
	 */
	float Value;

	/**
	 * What the variable was, while it is held.
	 */
	TOptional<float> Found;
};
