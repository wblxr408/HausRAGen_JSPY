@echo off
REM HausRAGen ML Service Launcher
REM Activates conda env and starts Flask API
call conda activate used_pytorch
cd /d %~dp0
python app.py
