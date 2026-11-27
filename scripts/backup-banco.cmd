@echo off
rem Backup diario do banco do Hennder CRM. Chamado pelo Agendador de Tarefas do Windows.
rem Roda a partir da pasta do projeto e grava o resultado em .data\backup.log.
cd /d "%~dp0.."
if not exist ".data" mkdir ".data"
echo [%date% %time%] iniciando >> ".data\backup.log"
node scripts\backup-banco.mjs >> ".data\backup.log" 2>&1
