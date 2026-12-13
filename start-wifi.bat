@echo off
cd /d "%~dp0"
set MEET_OPEN=1
python server.py --lan
if errorlevel 1 pause
