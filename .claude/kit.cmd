@echo off
rem `.claude\kit X` is `kit X` from PowerShell or cmd: runs the binary of this checkout, fetching it first through kit.sh (Git's sh).
setlocal
set /p KITVER=<"%~dp0bin.version"
if not exist "%~dp0bin\%KITVER%\kit.exe" (
  sh "%~dp0kit.sh" fetch 1>&2
  if errorlevel 1 (
    echo kit: no binary and it could not be fetched. Manual: sh .claude/kit.sh fetch 1>&2
    exit /b 1
  )
)
"%~dp0bin\%KITVER%\kit.exe" %*
exit /b %ERRORLEVEL%
