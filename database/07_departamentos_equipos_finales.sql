/* ============================================================================
   DB_MACSA_TICKETS - Catalogo final de departamentos, equipos y categorias
   Empacadora de camaron.
   Script idempotente: se puede ejecutar varias veces sin duplicar registros.
   ============================================================================ */

USE DB_MACSA_TICKETS;
GO

SET NOCOUNT ON;
SET XACT_ABORT ON;
GO

BEGIN TRY
    BEGIN TRANSACTION;

    /* Departamentos finales ------------------------------------------------- */
    IF NOT EXISTS (SELECT 1 FROM dbo.Departamentos WHERE nombre_departamento = N'Administracion')
        INSERT INTO dbo.Departamentos (nombre_departamento, ubicacion_planta)
        VALUES (N'Administracion', N'Oficinas administrativas');

    IF NOT EXISTS (SELECT 1 FROM dbo.Departamentos WHERE nombre_departamento = N'Produccion')
        INSERT INTO dbo.Departamentos (nombre_departamento, ubicacion_planta)
        VALUES (N'Produccion', N'Linea de proceso');

    IF NOT EXISTS (SELECT 1 FROM dbo.Departamentos WHERE nombre_departamento = N'Envios')
        INSERT INTO dbo.Departamentos (nombre_departamento, ubicacion_planta)
        VALUES (N'Envios', N'Area de envios');

    IF NOT EXISTS (SELECT 1 FROM dbo.Departamentos WHERE nombre_departamento = N'Salmuera')
        INSERT INTO dbo.Departamentos (nombre_departamento, ubicacion_planta)
        VALUES (N'Salmuera', N'Area de salmuera');

    /* Renombrados para conservar historial y referencias. */
    IF NOT EXISTS (SELECT 1 FROM dbo.Departamentos WHERE nombre_departamento = N'Control de Calidad')
       AND EXISTS (SELECT 1 FROM dbo.Departamentos WHERE nombre_departamento = N'Calidad')
        UPDATE dbo.Departamentos
           SET nombre_departamento = N'Control de Calidad',
               activo = 1
         WHERE nombre_departamento = N'Calidad';

    IF NOT EXISTS (SELECT 1 FROM dbo.Departamentos WHERE nombre_departamento = N'Control de Calidad')
        INSERT INTO dbo.Departamentos (nombre_departamento, ubicacion_planta)
        VALUES (N'Control de Calidad', N'Laboratorio de calidad');

    IF NOT EXISTS (SELECT 1 FROM dbo.Departamentos WHERE nombre_departamento = N'Recepcion')
       AND EXISTS (SELECT 1 FROM dbo.Departamentos WHERE nombre_departamento = N'Bodega')
        UPDATE dbo.Departamentos
           SET nombre_departamento = N'Recepcion',
               activo = 1
         WHERE nombre_departamento = N'Bodega';

    IF NOT EXISTS (SELECT 1 FROM dbo.Departamentos WHERE nombre_departamento = N'Recepcion')
        INSERT INTO dbo.Departamentos (nombre_departamento, ubicacion_planta)
        VALUES (N'Recepcion', N'Area de recepcion de producto');

    DECLARE @idAdministracion INT = (
        SELECT id_departamento FROM dbo.Departamentos WHERE nombre_departamento = N'Administracion'
    );
    DECLARE @idProduccion INT = (
        SELECT id_departamento FROM dbo.Departamentos WHERE nombre_departamento = N'Produccion'
    );
    DECLARE @idEnvios INT = (
        SELECT id_departamento FROM dbo.Departamentos WHERE nombre_departamento = N'Envios'
    );
    DECLARE @idSalmuera INT = (
        SELECT id_departamento FROM dbo.Departamentos WHERE nombre_departamento = N'Salmuera'
    );
    DECLARE @idControlCalidad INT = (
        SELECT id_departamento FROM dbo.Departamentos WHERE nombre_departamento = N'Control de Calidad'
    );
    DECLARE @idRecepcion INT = (
        SELECT id_departamento FROM dbo.Departamentos WHERE nombre_departamento = N'Recepcion'
    );

    DECLARE @idEmpaque INT = (
        SELECT id_departamento FROM dbo.Departamentos WHERE nombre_departamento = N'Empaque'
    );
    DECLARE @idCamaraFria INT = (
        SELECT id_departamento FROM dbo.Departamentos WHERE nombre_departamento = N'Camara Fria'
    );
    DECLARE @idMantenimiento INT = (
        SELECT id_departamento FROM dbo.Departamentos WHERE nombre_departamento = N'Mantenimiento'
    );
    DECLARE @idRecursosHumanos INT = (
        SELECT id_departamento FROM dbo.Departamentos WHERE nombre_departamento = N'Recursos Humanos'
    );
    DECLARE @idTecnologias INT = (
        SELECT id_departamento FROM dbo.Departamentos WHERE nombre_departamento = N'Tecnologias de la Informacion'
    );
    DECLARE @idBasculas INT = (
        SELECT id_departamento FROM dbo.Departamentos WHERE nombre_departamento = N'Basculas y Pesaje'
    );
    DECLARE @idCalidadAnterior INT = (
        SELECT id_departamento FROM dbo.Departamentos WHERE nombre_departamento = N'Calidad'
    );
    DECLARE @idBodegaAnterior INT = (
        SELECT id_departamento FROM dbo.Departamentos WHERE nombre_departamento = N'Bodega'
    );

    /* Reasignar equipos y usuarios de departamentos que salen del catalogo. */
    IF @idEmpaque IS NOT NULL
        UPDATE dbo.Equipos SET id_departamento = @idProduccion WHERE id_departamento = @idEmpaque;

    IF @idCamaraFria IS NOT NULL
        UPDATE dbo.Equipos SET id_departamento = @idEnvios WHERE id_departamento = @idCamaraFria;

    IF @idMantenimiento IS NOT NULL
        UPDATE dbo.Equipos SET id_departamento = @idProduccion WHERE id_departamento = @idMantenimiento;

    IF @idTecnologias IS NOT NULL
        UPDATE dbo.Equipos SET id_departamento = @idAdministracion WHERE id_departamento = @idTecnologias;

    IF @idCalidadAnterior IS NOT NULL
        UPDATE dbo.Equipos SET id_departamento = @idControlCalidad WHERE id_departamento = @idCalidadAnterior;

    IF @idBodegaAnterior IS NOT NULL
        UPDATE dbo.Equipos SET id_departamento = @idRecepcion WHERE id_departamento = @idBodegaAnterior;

    IF @idEmpaque IS NOT NULL
        UPDATE dbo.Usuarios SET id_departamento = @idProduccion WHERE id_departamento = @idEmpaque;

    IF @idCamaraFria IS NOT NULL
        UPDATE dbo.Usuarios SET id_departamento = @idEnvios WHERE id_departamento = @idCamaraFria;

    IF @idMantenimiento IS NOT NULL
        UPDATE dbo.Usuarios SET id_departamento = @idProduccion WHERE id_departamento = @idMantenimiento;

    IF @idRecursosHumanos IS NOT NULL
        UPDATE dbo.Usuarios SET id_departamento = @idAdministracion WHERE id_departamento = @idRecursosHumanos;

    IF @idTecnologias IS NOT NULL
        UPDATE dbo.Usuarios SET id_departamento = @idAdministracion WHERE id_departamento = @idTecnologias;

    IF @idBasculas IS NOT NULL
        UPDATE dbo.Usuarios SET id_departamento = @idRecepcion WHERE id_departamento = @idBasculas;

    IF @idCalidadAnterior IS NOT NULL
        UPDATE dbo.Usuarios SET id_departamento = @idControlCalidad WHERE id_departamento = @idCalidadAnterior;

    IF @idBodegaAnterior IS NOT NULL
        UPDATE dbo.Usuarios SET id_departamento = @idRecepcion WHERE id_departamento = @idBodegaAnterior;

    /* Seguridad: cualquier referencia restante a un area fuera del catalogo. */
    UPDATE u
       SET u.id_departamento = @idAdministracion
      FROM dbo.Usuarios u
     INNER JOIN dbo.Departamentos d ON d.id_departamento = u.id_departamento
     WHERE d.nombre_departamento NOT IN (
           N'Administracion', N'Produccion', N'Envios', N'Salmuera',
           N'Control de Calidad', N'Recepcion'
     );

    UPDATE e
       SET e.id_departamento = @idProduccion
      FROM dbo.Equipos e
     INNER JOIN dbo.Departamentos d ON d.id_departamento = e.id_departamento
     WHERE d.nombre_departamento NOT IN (
           N'Administracion', N'Produccion', N'Envios', N'Salmuera',
           N'Control de Calidad', N'Recepcion'
     );

    UPDATE dbo.Departamentos
       SET activo = 1
     WHERE nombre_departamento IN (
           N'Administracion', N'Produccion', N'Envios', N'Salmuera',
           N'Control de Calidad', N'Recepcion'
     );

    UPDATE dbo.Departamentos
       SET activo = 0
     WHERE nombre_departamento NOT IN (
           N'Administracion', N'Produccion', N'Envios', N'Salmuera',
           N'Control de Calidad', N'Recepcion'
     );

    /* Eliminar del catalogo las areas retiradas que ya no tengan referencias. */
    DELETE d
      FROM dbo.Departamentos d
     WHERE d.nombre_departamento NOT IN (
           N'Administracion', N'Produccion', N'Envios', N'Salmuera',
           N'Control de Calidad', N'Recepcion'
     )
       AND NOT EXISTS (
           SELECT 1 FROM dbo.Usuarios u WHERE u.id_departamento = d.id_departamento
       )
       AND NOT EXISTS (
           SELECT 1 FROM dbo.Equipos e WHERE e.id_departamento = d.id_departamento
       );

    /* Equipos --------------------------------------------------------------- */
    /* Liberar EQ-014, EQ-015 y EQ-016 para los nuevos equipos. */
    IF EXISTS (
        SELECT 1 FROM dbo.Equipos
         WHERE codigo_activo = N'EQ-014' AND nombre_equipo = N'Servidor IT 01'
    ) AND NOT EXISTS (SELECT 1 FROM dbo.Equipos WHERE codigo_activo = N'EQ-018')
        UPDATE dbo.Equipos
           SET codigo_activo = N'EQ-018'
         WHERE codigo_activo = N'EQ-014' AND nombre_equipo = N'Servidor IT 01';

    IF EXISTS (
        SELECT 1 FROM dbo.Equipos
         WHERE codigo_activo = N'EQ-015' AND nombre_equipo = N'PC Camara Fria 01'
    ) AND NOT EXISTS (SELECT 1 FROM dbo.Equipos WHERE codigo_activo = N'EQ-019')
        UPDATE dbo.Equipos
           SET codigo_activo = N'EQ-019'
         WHERE codigo_activo = N'EQ-015' AND nombre_equipo = N'PC Camara Fria 01';

    IF EXISTS (
        SELECT 1 FROM dbo.Equipos
         WHERE codigo_activo = N'EQ-016' AND nombre_equipo = N'Switch Produccion 01'
    ) AND NOT EXISTS (SELECT 1 FROM dbo.Equipos WHERE codigo_activo = N'EQ-020')
        UPDATE dbo.Equipos
           SET codigo_activo = N'EQ-020'
         WHERE codigo_activo = N'EQ-016' AND nombre_equipo = N'Switch Produccion 01';

    INSERT INTO dbo.Equipos (codigo_activo, nombre_equipo, categoria, marca, modelo, serie, id_departamento, estado_operativo, activo, fecha_ingreso)
    SELECT v.codigo, v.nombre, v.categoria, v.marca, v.modelo, v.serie, d.id_departamento, N'OPERATIVO', 1, v.fecha
    FROM (VALUES
        (N'EQ-014', N'PC Laboratorio Calidad 01',    N'PC',       CAST(NULL AS NVARCHAR(50)), CAST(NULL AS NVARCHAR(50)), CAST(NULL AS NVARCHAR(100)), N'Control de Calidad', CAST('2026-11-16' AS DATE)),
        (N'EQ-015', N'Lector Trazabilidad 01',       N'Lector',   CAST(NULL AS NVARCHAR(50)), CAST(NULL AS NVARCHAR(50)), CAST(NULL AS NVARCHAR(100)), N'Control de Calidad', CAST('2026-11-16' AS DATE)),
        (N'EQ-016', N'Terminal Pesaje Recepcion 01', N'Terminal', CAST(NULL AS NVARCHAR(50)), CAST(NULL AS NVARCHAR(50)), CAST(NULL AS NVARCHAR(100)), N'Recepcion',          CAST('2026-11-16' AS DATE))
    ) AS v (codigo, nombre, categoria, marca, modelo, serie, departamento, fecha)
    INNER JOIN dbo.Departamentos d ON d.nombre_departamento = v.departamento
    WHERE NOT EXISTS (
        SELECT 1
          FROM dbo.Equipos e
         WHERE e.codigo_activo = v.codigo OR e.nombre_equipo = v.nombre
    );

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

    UPDATE dbo.CategoriasProblema
       SET activo = 0
     WHERE NOT EXISTS (
           SELECT 1
             FROM @Categorias c
            WHERE c.nombre_categoria = dbo.CategoriasProblema.nombre_categoria
     );

    COMMIT TRANSACTION;
END TRY
BEGIN CATCH
    IF @@TRANCOUNT > 0 ROLLBACK TRANSACTION;
    THROW;
END CATCH
GO
