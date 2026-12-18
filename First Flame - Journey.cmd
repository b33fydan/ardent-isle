@echo off
setlocal
set "GODOT_EXE=%~dp0.qa\godot\Godot_v4.5.1-stable_win64.exe"
if not exist "%GODOT_EXE%" set "GODOT_EXE=godot.exe"
if not exist "%GODOT_EXE%" (
    where.exe godot.exe >nul 2>nul
    if errorlevel 1 (
        echo Godot was not found. Add Godot 4.5.1 as godot.exe on PATH.
        pause
        exit /b 1
    )
)
start "Ardent Isle" "%GODOT_EXE%" --path "%~dp0." --fullscreen res://isle_world/preview/Walkthrough.tscn -- --gi --shafts --contact --rain --griffin
