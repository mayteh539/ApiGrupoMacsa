/* ============================================================================
   Rol AUDITOR (solo lectura) para bases ya creadas.
   Se ejecuta despues de 13_push_tokens.sql y es idempotente.
   ============================================================================ */

USE DB_MACSA_TICKETS;
GO

SET NOCOUNT ON;
GO

IF NOT EXISTS (SELECT 1 FROM dbo.Roles WHERE nombre_rol = N'AUDITOR')
    INSERT INTO dbo.Roles (nombre_rol, descripcion)
    VALUES (N'AUDITOR', N'Consulta y exportacion de reportes y auditoria en solo lectura');
GO
