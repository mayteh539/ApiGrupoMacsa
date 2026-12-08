/* ============================================================================
   Login de aplicacion con permisos minimos (opcional).
   La API puede usar este login en produccion en lugar de sa.
   Cambie la contrasena antes de desplegar.
   ============================================================================ */

USE master;
GO

IF NOT EXISTS (SELECT 1 FROM sys.server_principals WHERE name = N'macsa_app')
BEGIN
    CREATE LOGIN macsa_app
        WITH PASSWORD = N'${DB_APP_LOGIN_PASSWORD}',
             CHECK_POLICY = ON,
             CHECK_EXPIRATION = OFF;
END
GO

USE DB_MACSA_TICKETS;
GO

IF NOT EXISTS (SELECT 1 FROM sys.database_principals WHERE name = N'macsa_app')
BEGIN
    CREATE USER macsa_app FOR LOGIN macsa_app;
END
GO

IF IS_ROLEMEMBER(N'db_datareader', N'macsa_app') = 0
    ALTER ROLE db_datareader ADD MEMBER macsa_app;
IF IS_ROLEMEMBER(N'db_datawriter', N'macsa_app') = 0
    ALTER ROLE db_datawriter ADD MEMBER macsa_app;
GRANT EXECUTE TO macsa_app;
GO
