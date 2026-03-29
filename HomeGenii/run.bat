@echo off
echo ======================================
echo  HausRAGen ML Service
echo  Environment: used_pytorch
echo ======================================
echo.
call conda activate used_pytorch
echo Active env: used_pytorch
python app.py
pause
