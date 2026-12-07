-- Normaliza el nombre mostrado por la cuenta administradora.
SET QUOTED_IDENTIFIER ON;
GO
SET NOCOUNT ON;

UPDATE dbo.Usuarios
   SET nombre_completo = N'Administrador de IT'
 WHERE usuario = N'admin';

SELECT id_usuario, usuario, nombre_completo
  FROM dbo.Usuarios
 WHERE usuario = N'admin';
GO
