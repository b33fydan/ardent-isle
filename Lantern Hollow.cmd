@echo off
setlocal
set "GODOT_EXE=%~dp0.qa\godot\Godot_v4.5.1-stable_win64.exe"
if not exist "%GODOT_EXE%" set "GODOT_EXE=godot.exe"
if not exist "%GODOT_EXE%" (
    where.exe godot.exe >nul 2>nul
    if errorlevel 1 (
        echo Open project.godot in Godot 4.5.1 and run storm/storm.tscn with F6.
        pause
        exit /b 1
    )
)
start "Lantern Hollow" "%GODOT_EXE%" --path "%~dp0." --fullscreen res://storm/storm.tscn
