@echo off
set ROOT=%~dp0..
powershell -ExecutionPolicy Bypass -File "%ROOT%\scripts\verify.ps1"
