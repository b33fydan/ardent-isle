@echo off
setlocal
set "GODOT_EXE=%~dp0.qa\godot\Godot_v4.5.1-stable_win64.exe"
if not exist "%GODOT_EXE%" set "GODOT_EXE=godot.exe"
if not exist "%GODOT_EXE%" (
    where.exe godot.exe >nul 2>nul
    if errorlevel 1 (
        echo Open project.godot in Godot 4.5.1 and press F5, then B and J.
        pause
        exit /b 1
    )
)
start "Ardent Isle" "%GODOT_EXE%" --path "%~dp0." --fullscreen -- --gi --shafts --contact --rain --griffin
