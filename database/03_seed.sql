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
IF NOT EXISTS (SELECT 1 FROM dbo.Roles WHERE nombre_rol = N'AUDITOR')
    INSERT INTO dbo.Roles (nombre_rol, descripcion) VALUES (N'AUDITOR', N'Consulta y exportacion de reportes y auditoria en solo lectura');
GO

/* Departamentos ------------------------------------------------------------ */
IF NOT EXISTS (SELECT 1 FROM dbo.Departamentos)
BEGIN
    INSERT INTO dbo.Departamentos (nombre_departamento, ubicacion_planta) VALUES
        (N'Administracion',    N'Oficinas administrativas'),
        (N'Produccion',        N'Linea de proceso'),
        (N'Envios',            N'Area de envios'),
        (N'Salmuera',          N'Area de salmuera'),
        (N'Control de Calidad',N'Laboratorio de calidad'),
        (N'Recepcion',         N'Area de recepcion de producto');
END
GO

/* Categorias de problema --------------------------------------------------- */
IF NOT EXISTS (SELECT 1 FROM dbo.CategoriasProblema)
BEGIN
    INSERT INTO dbo.CategoriasProblema (nombre_categoria, descripcion) VALUES
        (N'Fallo de Internet / Internet lento', N'Perdida de enlace, lentitud o problemas de red local'),
        (N'Falla en Sistema Administrativo / ERP', N'Errores en ERP, sistema administrativo o permisos'),
        (N'Falla de Computadora / Hardware', N'Fallo de equipo, fuente de poder, discos o perifericos'),
        (N'Falla de Bascula / Pesaje', N'Problemas con basculas, indicadores o sistemas de pesaje'),
        (N'Falla de Refrigeracion / Camara Fria', N'Fallas de refrigeracion, sensores o camaras frias'),
        (N'Falla en Equipo de Salmuera / Proceso', N'Fallas en equipos y procesos de salmuera'),
        (N'Correo Electrónico / Accesos', N'Problemas de correo electronico, cuentas y accesos'),
        (N'Falla de Telefonía IP', N'Fallas de telefonia IP, extensiones o llamadas');
END
GO

/* Equipos demo ------------------------------------------------------------- */
INSERT INTO dbo.Equipos (codigo_activo, nombre_equipo, categoria, marca, modelo, serie, id_departamento, estado_operativo, activo, fecha_ingreso)
SELECT v.codigo, v.nombre, v.categoria, v.marca, v.modelo, v.serie, d.id_departamento, N'OPERATIVO', 1, v.fecha
FROM (VALUES
    (N'EQ-001', N'PC Empaque 01',                   N'PC',             N'Dell',           N'OptiPlex 7090',   N'DL7090-0001', N'Produccion',        CAST('2024-01-15' AS DATE)),
    (N'EQ-002', N'PC Empaque 02',                   N'PC',             N'Dell',           N'OptiPlex 7090',   N'DL7090-0002', N'Produccion',        CAST('2024-01-15' AS DATE)),
    (N'EQ-003', N'Impresora Empaque 01',            N'Impresora',      N'Zebra',          N'ZT411',           N'ZB411-0003',  N'Produccion',        CAST('2024-02-10' AS DATE)),
    (N'EQ-004', N'Bascula Bodega 01',               N'Bascula',        N'Mettler Toledo', N'ICS689',          N'MT689-0004',  N'Recepcion',         CAST('2023-11-05' AS DATE)),
    (N'EQ-005', N'Switch Bodega 01',                N'Switch',         N'Cisco',          N'CBS350-24T',      N'CS350-0005',  N'Recepcion',         CAST('2023-09-20' AS DATE)),
    (N'EQ-006', N'PC Calidad 01',                   N'PC',             N'HP',             N'ProDesk 600 G6',  N'HP600-0006',  N'Control de Calidad',CAST('2024-03-01' AS DATE)),
    (N'EQ-007', N'PC Administracion 01',            N'PC',             N'Lenovo',         N'ThinkCentre M70', N'LN70-0007',   N'Administracion',    CAST('2024-04-12' AS DATE)),
    (N'EQ-008', N'Router / Wi-Fi Admin 01',         N'Router',         NULL,              NULL,               NULL,           N'Administracion',    CAST('2026-11-16' AS DATE)),
    (N'EQ-009', N'Laptop Exportaciones 01',         N'Laptop',         NULL,              NULL,               NULL,           N'Administracion',    CAST('2026-11-16' AS DATE)),
    (N'EQ-010', N'UPS Respaldo Admin 01',           N'UPS',            NULL,              NULL,               NULL,           N'Administracion',    CAST('2026-11-16' AS DATE)),
    (N'EQ-011', N'Bascula Digital Planta 01',       N'Bascula',        NULL,              NULL,               NULL,           N'Produccion',        CAST('2026-11-16' AS DATE)),
    (N'EQ-012', N'Camara Fria Despacho 01',         N'Refrigeracion',  NULL,              NULL,               NULL,           N'Envios',            CAST('2026-11-16' AS DATE)),
    (N'EQ-013', N'Panel Control Tanque Salmuera 01',N'Panel de control',NULL,             NULL,               NULL,           N'Salmuera',          CAST('2026-11-16' AS DATE)),
    (N'EQ-014', N'PC Laboratorio Calidad 01',       N'PC',             NULL,              NULL,               NULL,           N'Control de Calidad',CAST('2026-11-16' AS DATE)),
    (N'EQ-015', N'Lector Trazabilidad 01',          N'Lector',         NULL,              NULL,               NULL,           N'Control de Calidad',CAST('2026-11-16' AS DATE)),
    (N'EQ-016', N'Terminal Pesaje Recepcion 01',    N'Terminal',       NULL,              NULL,               NULL,           N'Recepcion',         CAST('2026-11-16' AS DATE)),
    (N'EQ-017', N'PC Mantenimiento 01',             N'PC',             N'HP',             N'ProDesk 400 G7',  N'HP400-0017',  N'Produccion',        CAST('2024-06-30' AS DATE)),
    (N'EQ-018', N'Servidor IT 01',                  N'Servidor',       N'Dell',           N'PowerEdge R750',  N'PE750-0009',  N'Administracion',    CAST('2023-06-01' AS DATE)),
    (N'EQ-019', N'PC Camara Fria 01',               N'PC',             N'Dell',           N'OptiPlex 3080',   N'DL3080-0019', N'Envios',            CAST('2023-08-18' AS DATE)),
    (N'EQ-020', N'Switch Produccion 01',            N'Switch',         N'Ubiquiti',       N'USW-24-POE',      N'UB24-0020',   N'Produccion',        CAST('2024-05-22' AS DATE))
) AS v (codigo, nombre, categoria, marca, modelo, serie, departamento, fecha)
INNER JOIN dbo.Departamentos d ON d.nombre_departamento = v.departamento
WHERE NOT EXISTS (
    SELECT 1
    FROM dbo.Equipos e
    WHERE e.codigo_activo = v.codigo OR e.nombre_equipo = v.nombre
);
GO
