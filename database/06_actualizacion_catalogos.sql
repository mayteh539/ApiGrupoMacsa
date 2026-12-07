/* ============================================================================
   DB_MACSA_TICKETS - Actualizacion de catalogos para planta empacadora de camaron
   Departamentos, equipos y categorias de falla.
   Script idempotente: se puede ejecutar varias veces sin duplicar registros.
   ============================================================================ */

USE DB_MACSA_TICKETS;
GO

SET NOCOUNT ON;
SET XACT_ABORT ON;
GO

BEGIN TRY
    BEGIN TRANSACTION;

    /* Departamentos --------------------------------------------------------- */
    IF NOT EXISTS (SELECT 1 FROM dbo.Departamentos WHERE nombre_departamento = N'Envios')
        INSERT INTO dbo.Departamentos (nombre_departamento, ubicacion_planta)
        VALUES (N'Envios', N'Area de envios');

    IF NOT EXISTS (SELECT 1 FROM dbo.Departamentos WHERE nombre_departamento = N'Salmuera')
        INSERT INTO dbo.Departamentos (nombre_departamento, ubicacion_planta)
        VALUES (N'Salmuera', N'Area de salmuera');

    UPDATE dbo.Departamentos
       SET activo = 1
     WHERE nombre_departamento IN (N'Envios', N'Salmuera');

    /* Categorias de problema ------------------------------------------------ */
    DECLARE @Categorias TABLE (
        nombre_categoria NVARCHAR(80)  NOT NULL,
        descripcion      NVARCHAR(200) NULL
    );

    INSERT INTO @Categorias (nombre_categoria, descripcion) VALUES
        (N'Fallo de Internet / Internet lento',     N'Perdida de enlace, lentitud o problemas de red local'),
        (N'Falla en Sistema Administrativo / ERP',  N'Errores en ERP, sistema administrativo o permisos'),
        (N'Falla de Computadora / Hardware',        N'Fallo de equipo, fuente de poder, discos o perifericos'),
        (N'Falla de Bascula / Pesaje',              N'Problemas con basculas, indicadores o sistemas de pesaje'),
        (N'Falla de Refrigeracion / Camara Fria',   N'Fallas de refrigeracion, sensores o camaras frias'),
        (N'Falla en Equipo de Salmuera / Proceso',  N'Fallas en equipos y procesos de salmuera'),
        (N'Correo Electrónico / Accesos',           N'Problemas de correo electronico, cuentas y accesos'),
        (N'Falla de Telefonía IP',                  N'Fallas de telefonia IP, extensiones o llamadas');

    INSERT INTO dbo.CategoriasProblema (nombre_categoria, descripcion, activo)
    SELECT c.nombre_categoria, c.descripcion, 1
      FROM @Categorias c
     WHERE NOT EXISTS (
           SELECT 1
             FROM dbo.CategoriasProblema cp
            WHERE cp.nombre_categoria = c.nombre_categoria
     );

    UPDATE cp
       SET cp.descripcion = c.descripcion,
           cp.activo = 1
      FROM dbo.CategoriasProblema cp
     INNER JOIN @Categorias c ON c.nombre_categoria = cp.nombre_categoria;

    /* Las categorias anteriores se conservan por historial, pero inactivas. */
    UPDATE dbo.CategoriasProblema
       SET activo = 0
     WHERE NOT EXISTS (
           SELECT 1
             FROM @Categorias c
            WHERE c.nombre_categoria = dbo.CategoriasProblema.nombre_categoria
     );

    /* Equipos --------------------------------------------------------------- */
    /* Liberar codigos EQ-009 a EQ-012 que ya pertenecen a otros equipos.      */
    IF EXISTS (
        SELECT 1 FROM dbo.Equipos
         WHERE codigo_activo = N'EQ-009' AND nombre_equipo = N'Servidor IT 01'
    ) AND NOT EXISTS (SELECT 1 FROM dbo.Equipos WHERE codigo_activo = N'EQ-014')
        UPDATE dbo.Equipos
           SET codigo_activo = N'EQ-014'
         WHERE codigo_activo = N'EQ-009' AND nombre_equipo = N'Servidor IT 01';

    IF EXISTS (
        SELECT 1 FROM dbo.Equipos
         WHERE codigo_activo = N'EQ-010' AND nombre_equipo = N'PC Camara Fria 01'
    ) AND NOT EXISTS (SELECT 1 FROM dbo.Equipos WHERE codigo_activo = N'EQ-015')
        UPDATE dbo.Equipos
           SET codigo_activo = N'EQ-015'
         WHERE codigo_activo = N'EQ-010' AND nombre_equipo = N'PC Camara Fria 01';

    IF EXISTS (
        SELECT 1 FROM dbo.Equipos
         WHERE codigo_activo = N'EQ-011' AND nombre_equipo = N'Switch Produccion 01'
    ) AND NOT EXISTS (SELECT 1 FROM dbo.Equipos WHERE codigo_activo = N'EQ-016')
        UPDATE dbo.Equipos
           SET codigo_activo = N'EQ-016'
         WHERE codigo_activo = N'EQ-011' AND nombre_equipo = N'Switch Produccion 01';

    IF EXISTS (
        SELECT 1 FROM dbo.Equipos
         WHERE codigo_activo = N'EQ-012' AND nombre_equipo = N'PC Mantenimiento 01'
    ) AND NOT EXISTS (SELECT 1 FROM dbo.Equipos WHERE codigo_activo = N'EQ-017')
        UPDATE dbo.Equipos
           SET codigo_activo = N'EQ-017'
         WHERE codigo_activo = N'EQ-012' AND nombre_equipo = N'PC Mantenimiento 01';

    /* Retirar Impresora Admin 01. Si tuviera tickets, se conserva inactiva
       con otro codigo para no romper el historial.                          */
    DECLARE @idImpresoraAdmin INT = (
        SELECT id_equipo
          FROM dbo.Equipos
         WHERE codigo_activo = N'EQ-008' AND nombre_equipo = N'Impresora Admin 01'
    );

    IF @idImpresoraAdmin IS NOT NULL
    BEGIN
        IF EXISTS (SELECT 1 FROM dbo.Tickets WHERE id_equipo = @idImpresoraAdmin)
            UPDATE dbo.Equipos
               SET codigo_activo = CONCAT(N'EQ-008-RETIRADO-', @idImpresoraAdmin),
                   activo = 0
             WHERE id_equipo = @idImpresoraAdmin;
        ELSE
            DELETE FROM dbo.Equipos WHERE id_equipo = @idImpresoraAdmin;
    END

    INSERT INTO dbo.Equipos (codigo_activo, nombre_equipo, categoria, marca, modelo, serie, id_departamento, estado_operativo, activo, fecha_ingreso)
    SELECT v.codigo, v.nombre, v.categoria, v.marca, v.modelo, v.serie, d.id_departamento, N'OPERATIVO', 1, v.fecha
    FROM (VALUES
        (N'EQ-008', N'Router / Wi-Fi Admin 01',         N'Router',          CAST(NULL AS NVARCHAR(50)), CAST(NULL AS NVARCHAR(50)), CAST(NULL AS NVARCHAR(100)), N'Administracion', CAST('2026-11-16' AS DATE)),
        (N'EQ-009', N'Laptop Exportaciones 01',         N'Laptop',          CAST(NULL AS NVARCHAR(50)), CAST(NULL AS NVARCHAR(50)), CAST(NULL AS NVARCHAR(100)), N'Administracion', CAST('2026-11-16' AS DATE)),
        (N'EQ-010', N'UPS Respaldo Admin 01',           N'UPS',             CAST(NULL AS NVARCHAR(50)), CAST(NULL AS NVARCHAR(50)), CAST(NULL AS NVARCHAR(100)), N'Administracion', CAST('2026-11-16' AS DATE)),
        (N'EQ-011', N'Bascula Digital Planta 01',       N'Bascula',         CAST(NULL AS NVARCHAR(50)), CAST(NULL AS NVARCHAR(50)), CAST(NULL AS NVARCHAR(100)), N'Produccion',     CAST('2026-11-16' AS DATE)),
        (N'EQ-012', N'Camara Fria Despacho 01',         N'Refrigeracion',   CAST(NULL AS NVARCHAR(50)), CAST(NULL AS NVARCHAR(50)), CAST(NULL AS NVARCHAR(100)), N'Envios',         CAST('2026-11-16' AS DATE)),
        (N'EQ-013', N'Panel Control Tanque Salmuera 01',N'Panel de control',CAST(NULL AS NVARCHAR(50)), CAST(NULL AS NVARCHAR(50)), CAST(NULL AS NVARCHAR(100)), N'Salmuera',       CAST('2026-11-16' AS DATE))
    ) AS v (codigo, nombre, categoria, marca, modelo, serie, departamento, fecha)
    INNER JOIN dbo.Departamentos d ON d.nombre_departamento = v.departamento
    WHERE NOT EXISTS (
        SELECT 1
          FROM dbo.Equipos e
         WHERE e.codigo_activo = v.codigo OR e.nombre_equipo = v.nombre
    );

    COMMIT TRANSACTION;
END TRY
BEGIN CATCH
    IF @@TRANCOUNT > 0 ROLLBACK TRANSACTION;
    THROW;
END CATCH
GO
