@echo off
chcp 65001 >nul
cd /d "%~dp0"
echo 와이파이가 달라도 열리는 임시 인터넷 주소를 만듭니다. 잠시 기다려 주세요.
set "NODE=node"
where node >nul 2>nul || set "NODE=%ProgramFiles%\nodejs\node.exe"
"%NODE%" server.mjs --share
pause
