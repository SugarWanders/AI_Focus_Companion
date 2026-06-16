@echo off
:: 取得bat自身所在資料夾
set "BASE=%~dp0"
:: 切換到bat所在目錄
cd /d "%BASE%"
:: 執行electron
"%BASE%node_modules\electron\dist\electron.exe" .
pause