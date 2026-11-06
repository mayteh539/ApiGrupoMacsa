/* ============================================================================
   DB_MACSA_TICKETS - Datos iniciales (catalogos y activos demo)
   Los usuarios demo se crean con: npm run seed:users (bcrypt)
   ============================================================================ */

USE DB_MACSA_TICKETS;
GO

SET NOCOUNT ON;
GO

/* Roles ------------------------------------------------------------------- */
IF NOT EXISTS (SELECT 1 FROM dbo.Roles WHERE nombre_rol = N'ADMIN_IT')
    INSERT INTO dbo.Roles (nombre_rol, descripcion) VALUES (N'ADMIN_IT', N'Administrador del departamento de IT');
IF NOT EXISTS (SELECT 1 FROM dbo.Roles WHERE nombre_rol = N'TECNICO_IT')
    INSERT INTO dbo.Roles (nombre_rol, descripcion) VALUES (N'TECNICO_IT', N'Tecnico de soporte de campo y redes');
IF NOT EXISTS (SELECT 1 FROM dbo.Roles WHERE nombre_rol = N'SOLICITANTE')
    INSERT INTO dbo.Roles (nombre_rol, descripcion) VALUES (N'SOLICITANTE', N'Personal operativo y administrativo de planta');
GO

/* Departamentos ------------------------------------------------------------ */
IF NOT EXISTS (SELECT 1 FROM dbo.Departamentos)
BEGIN
    INSERT INTO dbo.Departamentos (nombre_departamento, ubicacion_planta) VALUES
        (N'Produccion',        N'Linea de proceso'),
        (N'Empaque',           N'Area de empaque'),
        (N'Bodega',            N'Bodega de producto terminado'),
        (N'Camara Fria',       N'Cuarto frio'),
        (N'Calidad',           N'Laboratorio de calidad'),
        (N'Mantenimiento',     N'Taller de mantenimiento'),
        (N'Recursos Humanos',  N'Oficinas administrativas'),
        (N'Administracion',    N'Oficinas administrativas'),
        (N'Tecnologias de la Informacion', N'Oficinas de IT'),
        (N'Basculas y Pesaje', N'Area de recepcion');
END
GO

/* Categorias de problema --------------------------------------------------- */
IF NOT EXISTS (SELECT 1 FROM dbo.CategoriasProblema)
BEGIN
    INSERT INTO dbo.CategoriasProblema (nombre_categoria, descripcion) VALUES
        (N'Internet / Conectividad', N'Perdida de enlace, cable danado, problemas de red local'),
        (N'Hardware / Equipo danado', N'Fallo en fuente de poder, perifericos, discos duros, balanzas'),
        (N'Software / Aplicaciones', N'Errores en ERP, sistema de facturacion, permisos de sistema'),
        (N'Redes', N'Switches, access points, cableado estructurado y VLAN'),
        (N'Impresoras y Escaneres', N'Atasco, falta de toner, desconfiguracion de red'),
        (N'Otros', N'Requerimientos especiales no clasificados');
END
GO

/* Equipos demo ------------------------------------------------------------- */
INSERT INTO dbo.Equipos (codigo_activo, nombre_equipo, categoria, marca, modelo, serie, id_departamento, estado_operativo, activo, fecha_ingreso)
SELECT v.codigo, v.nombre, v.categoria, v.marca, v.modelo, v.serie, d.id_departamento, N'OPERATIVO', 1, v.fecha
FROM (VALUES
    (N'EQ-001', N'PC Empaque 01',        N'PC',        N'Dell',           N'OptiPlex 7090', N'DL7090-0001', N'Empaque',           CAST('2024-01-15' AS DATE)),
    (N'EQ-002', N'PC Empaque 02',        N'PC',        N'Dell',           N'OptiPlex 7090', N'DL7090-0002', N'Empaque',           CAST('2024-01-15' AS DATE)),
    (N'EQ-003', N'Impresora Empaque 01', N'Impresora', N'Zebra',          N'ZT411',         N'ZB411-0003',  N'Empaque',           CAST('2024-02-10' AS DATE)),
    (N'EQ-004', N'Bascula Bodega 01',    N'Bascula',   N'Mettler Toledo', N'ICS689',        N'MT689-0004',  N'Bodega',            CAST('2023-11-05' AS DATE)),
    (N'EQ-005', N'Switch Bodega 01',     N'Switch',    N'Cisco',          N'CBS350-24T',    N'CS350-0005',  N'Bodega',            CAST('2023-09-20' AS DATE)),
    (N'EQ-006', N'PC Calidad 01',        N'PC',        N'HP',             N'ProDesk 600 G6',N'HP600-0006',  N'Calidad',           CAST('2024-03-01' AS DATE)),
    (N'EQ-007', N'PC Administracion 01', N'PC',        N'Lenovo',         N'ThinkCentre M70',N'LN70-0007',  N'Administracion',    CAST('2024-04-12' AS DATE)),
    (N'EQ-008', N'Impresora Admin 01',   N'Impresora', N'HP',             N'LaserJet M404', N'HPM404-0008', N'Administracion',    CAST('2024-04-12' AS DATE)),
    (N'EQ-009', N'Servidor IT 01',       N'Servidor',  N'Dell',           N'PowerEdge R750',N'PE750-0009',  N'Tecnologias de la Informacion', CAST('2023-06-01' AS DATE)),
    (N'EQ-010', N'PC Camara Fria 01',    N'PC',        N'Dell',           N'OptiPlex 3080', N'DL3080-0010', N'Camara Fria',       CAST('2023-08-18' AS DATE)),
    (N'EQ-011', N'Switch Produccion 01', N'Switch',    N'Ubiquiti',       N'USW-24-POE',    N'UB24-0011',   N'Produccion',        CAST('2024-05-22' AS DATE)),
    (N'EQ-012', N'PC Mantenimiento 01',  N'PC',        N'HP',             N'ProDesk 400 G7',N'HP400-0012',  N'Mantenimiento',     CAST('2024-06-30' AS DATE))
) AS v (codigo, nombre, categoria, marca, modelo, serie, departamento, fecha)
INNER JOIN dbo.Departamentos d ON d.nombre_departamento = v.departamento
WHERE NOT EXISTS (SELECT 1 FROM dbo.Equipos e WHERE e.codigo_activo = v.codigo);
GO
