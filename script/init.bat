@echo off
echo =================================================================
echo   REINITIALISATION DE LA BASE DE DONNEES GESTION MULTISERVICE
echo =================================================================
echo.
echo ATTENTION : Cette action va effacer toutes les donnees existantes !
echo.
set /p MYSQL_USER="Entrez votre utilisateur MySQL (par defaut: root) : "
if "%MYSQL_USER%"=="" set MYSQL_USER=root

set /p MYSQL_PASS="Entrez votre mot de passe MySQL (laissez vide si aucun) : "

if "%MYSQL_PASS%"=="" (
    set AUTH=-u %MYSQL_USER%
) else (
    set AUTH=-u %MYSQL_USER% -p"%MYSQL_PASS%"
)

echo.
echo [1/3] Suppression de la base de donnees existante...
mysql %AUTH% -e "DROP DATABASE IF EXISTS gestion_multiservice;"

echo [2/3] Creation de la structure (scriptv1.sql)...
mysql %AUTH% < scriptv1.sql

echo [3/3] Insertion des donnees de base (donnev1.sql)...
mysql %AUTH% < donnev1.sql

echo.
echo =================================================================
echo Termine avec succes !
echo =================================================================
pause
