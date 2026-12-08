import { env } from './environment';

export const swaggerDocument = {
  openapi: '3.0.3',
  info: {
    title: 'API de Tickets de Soporte Tecnico - Grupo Macsa',
    version: '1.0.0',
    description:
      'API REST para la gestion de tickets de soporte de IT de Grupo Macsa. ' +
      'Incluye autenticacion JWT, maquina de estados, kardex inmutable, evidencias fotograficas, ' +
      'encuesta de satisfaccion y reporteria.',
  },
  servers: [
    {
      url: env.PUBLIC_BASE_URL,
      description: 'Servidor configurado',
    },
  ],
  tags: [
    { name: 'Auth', description: 'Autenticacion y perfil' },
    { name: 'Usuarios', description: 'Gestion de usuarios' },
    { name: 'Empleados', description: 'Maestro de personal y trazabilidad de cuentas' },
    { name: 'Catalogos', description: 'Departamentos y categorias' },
    { name: 'Equipos', description: 'Activos de la planta' },
    { name: 'Tickets', description: 'Ciclo de vida de los tickets' },
    { name: 'Encuestas', description: 'Encuesta de satisfaccion' },
    { name: 'Reportes', description: 'Indicadores y dashboards' },
    { name: 'Notificaciones', description: 'Avisos de tickets y cambios de estado' },
    { name: 'Auditoria', description: 'Historial global de acciones y eliminaciones (ADMIN_IT)' },
  ],
  components: {
    securitySchemes: {
      bearerAuth: {
        type: 'http',
        scheme: 'bearer',
        bearerFormat: 'JWT',
      },
    },
    schemas: {
      Error: {
        type: 'object',
        properties: {
          error: {
            type: 'object',
            properties: {
              code: { type: 'string', example: 'VALIDATION_ERROR' },
              message: { type: 'string', example: 'Datos invalidos' },
              details: { type: 'array', items: { type: 'object' } },
            },
          },
        },
      },
      LoginRequest: {
        type: 'object',
        required: ['usuario', 'password'],
        properties: {
          usuario: { type: 'string', example: 'admin' },
          password: { type: 'string', example: '********' },
        },
      },
      User: {
        type: 'object',
        properties: {
          id_usuario: { type: 'integer' },
          nombre_completo: { type: 'string' },
          usuario: { type: 'string' },
          correo: { type: 'string', nullable: true },
          telefono: { type: 'string', nullable: true },
          activo: { type: 'boolean' },
          rol: { type: 'string', enum: ['ADMIN_IT', 'TECNICO_IT', 'SOLICITANTE'] },
          id_departamento: { type: 'integer' },
          departamento: { type: 'string' },
          id_empleado: { type: 'integer', nullable: true },
          empleado_nombre: { type: 'string', nullable: true },
          puesto: { type: 'string', nullable: true },
          area_centro_costo: { type: 'string', nullable: true },
          es_personal_it: { type: 'boolean', nullable: true },
        },
      },
      Employee: {
        type: 'object',
        properties: {
          id_empleado: { type: 'integer' },
          nombre: { type: 'string', example: 'Sofia Ramirez' },
          puesto: { type: 'string', example: 'Administradora de IT' },
          area_centro_costo: { type: 'string', example: 'Administracion' },
          es_personal_it: { type: 'boolean', description: 'Solo IT puede recibir tickets' },
          correo: { type: 'string', nullable: true },
          telefono: { type: 'string', nullable: true },
          activo: { type: 'boolean' },
          tiene_usuario: { type: 'boolean' },
          id_usuario: { type: 'integer', nullable: true },
        },
      },
      Ticket: {
        type: 'object',
        properties: {
          id_ticket: { type: 'integer' },
          codigo_ticket: { type: 'string', nullable: true, example: 'TCK-2026-0001' },
          asunto: { type: 'string' },
          descripcion_problema: { type: 'string' },
          como_ocurrio: { type: 'string', nullable: true },
          prioridad: { type: 'string', enum: ['BAJA', 'MEDIA', 'ALTA', 'CRITICA'] },
          estado: {
            type: 'string',
            enum: ['ABIERTO', 'ASIGNADO', 'EN_PROCESO', 'RESUELTO', 'CERRADO', 'CANCELADO'],
          },
          fecha_creacion: { type: 'string', format: 'date-time' },
          solicitante: { type: 'string' },
          tecnico: { type: 'string', nullable: true },
          id_empleado: { type: 'integer', nullable: true },
          empleado: { type: 'string', nullable: true },
          area_centro_costo: { type: 'string', nullable: true },
          id_empleado_equipo: { type: 'integer', nullable: true },
          empleado_equipo: { type: 'string', nullable: true },
          area_centro_costo_equipo: { type: 'string', nullable: true },
          nombre_equipo: { type: 'string' },
          nombre_categoria: { type: 'string' },
        },
      },
      CreateTicketRequest: {
        type: 'object',
        required: ['id_equipo', 'id_categoria', 'asunto', 'descripcion_problema'],
        properties: {
          id_equipo: { type: 'integer', example: 1 },
          id_categoria: { type: 'integer', example: 1 },
          asunto: { type: 'string', example: 'PC sin acceso a la red' },
          descripcion_problema: {
            type: 'string',
            example: 'La PC de empaque no tiene conexion desde esta manana',
          },
          como_ocurrio: { type: 'string', nullable: true },
          prioridad: { type: 'string', enum: ['BAJA', 'MEDIA', 'ALTA', 'CRITICA'] },
          imagen: { type: 'string', format: 'binary', description: 'Evidencia JPG/PNG/WEBP' },
        },
      },
      TicketAssetOption: {
        type: 'object',
        properties: {
          id_equipo: { type: 'integer' },
          codigo_activo: { type: 'string', example: 'EQ-014' },
          nombre_equipo: { type: 'string', example: 'Impresora termica' },
          departamento: { type: 'string', example: 'Produccion' },
        },
      },
      Asset: {
        type: 'object',
        properties: {
          id_equipo: { type: 'integer' },
          codigo_activo: { type: 'string', example: 'EQ-014' },
          nombre_equipo: { type: 'string', example: 'Impresora termica' },
          categoria: { type: 'string', example: 'Impresora' },
          marca: { type: 'string', nullable: true },
          modelo: { type: 'string', nullable: true },
          serie: { type: 'string', nullable: true },
          id_departamento: { type: 'integer' },
          departamento: { type: 'string', example: 'Produccion' },
          id_empleado_responsable: {
            type: 'integer',
            nullable: true,
            description: 'Empleado responsable del activo; debe estar activo',
          },
          empleado_responsable: { type: 'string', nullable: true },
          area_centro_costo_responsable: {
            type: 'string',
            nullable: true,
            description: 'Centro de costo congelado al asignar al responsable',
            example: 'Produccion',
          },
          estado_operativo: {
            type: 'string',
            enum: ['OPERATIVO', 'EN_MANTENIMIENTO', 'DE_BAJA', 'FUERA_DE_SERVICIO'],
          },
          activo: { type: 'boolean' },
          fecha_ingreso: { type: 'string', format: 'date', nullable: true },
        },
      },
      CreateAssetRequest: {
        type: 'object',
        required: ['codigo_activo', 'nombre_equipo', 'categoria', 'id_departamento'],
        properties: {
          codigo_activo: { type: 'string', example: 'EQ-014' },
          nombre_equipo: { type: 'string', example: 'Impresora termica' },
          categoria: { type: 'string', example: 'Impresora' },
          marca: { type: 'string', nullable: true },
          modelo: { type: 'string', nullable: true },
          serie: { type: 'string', nullable: true },
          id_departamento: { type: 'integer', example: 2 },
          id_empleado_responsable: {
            type: 'integer',
            nullable: true,
            description: 'Empleado activo que queda como responsable del equipo',
          },
          estado_operativo: {
            type: 'string',
            enum: ['OPERATIVO', 'EN_MANTENIMIENTO', 'DE_BAJA', 'FUERA_DE_SERVICIO'],
          },
          activo: { type: 'boolean' },
          fecha_ingreso: { type: 'string', format: 'date', nullable: true },
        },
      },
      SurveyRequest: {
        type: 'object',
        required: ['soluciono_problema', 'nivel_satisfaccion'],
        properties: {
          soluciono_problema: { type: 'boolean' },
          nivel_satisfaccion: { type: 'integer', minimum: 1, maximum: 5 },
          comentarios: { type: 'string', nullable: true },
        },
      },
      AuditoriaEvento: {
        type: 'object',
        properties: {
          id_auditoria: { type: 'integer' },
          entidad: { type: 'string', example: 'Ticket' },
          registro_id: { type: 'integer' },
          accion: { type: 'string', example: 'ELIMINAR' },
          id_usuario_actor: { type: 'integer', nullable: true },
          nombre_actor: { type: 'string', nullable: true },
          rol_actor: { type: 'string', example: 'ADMIN_IT', nullable: true },
          rol_actor_label: { type: 'string', example: 'Administrador' },
          resumen_datos: { type: 'string', description: 'JSON legible con el registro afectado' },
          fecha_evento: { type: 'string', format: 'date-time' },
        },
      },
    },
  },
  security: [{ bearerAuth: [] }],
  paths: {
    '/auth/login': {
      post: {
        tags: ['Auth'],
        summary: 'Iniciar sesion',
        security: [],
        requestBody: {
          required: true,
          content: { 'application/json': { schema: { $ref: '#/components/schemas/LoginRequest' } } },
        },
        responses: {
          200: { description: 'Token JWT y perfil del usuario' },
          401: { description: 'Credenciales invalidas' },
        },
      },
    },
    '/auth/me': {
      get: {
        tags: ['Auth'],
        summary: 'Perfil del usuario autenticado',
        responses: { 200: { description: 'Perfil' }, 401: { description: 'No autenticado' } },
      },
    },
    '/auth/perfil': {
      patch: {
        tags: ['Auth'],
        summary: 'Actualizar el nombre completo del perfil',
        requestBody: {
          required: true,
          content: {
            'application/json': {
              schema: {
                type: 'object',
                required: ['nombre_completo'],
                properties: { nombre_completo: { type: 'string', minLength: 2, maxLength: 150 } },
              },
            },
          },
        },
        responses: { 200: { description: 'Perfil actualizado' }, 422: { description: 'Datos invalidos' } },
      },
    },
    '/auth/change-password': {
      post: {
        tags: ['Auth'],
        summary: 'Cambiar contrasena',
        requestBody: {
          required: true,
          content: {
            'application/json': {
              schema: {
                type: 'object',
                required: ['currentPassword', 'newPassword'],
                properties: {
                  currentPassword: { type: 'string' },
                  newPassword: { type: 'string', minLength: 8 },
                },
              },
            },
          },
        },
        responses: { 204: { description: 'Contrasena actualizada' } },
      },
    },
    '/usuarios': {
      get: {
        tags: ['Usuarios'],
        summary: 'Listar usuarios (ADMIN_IT)',
        parameters: [
          { name: 'rol', in: 'query', schema: { type: 'string' } },
          { name: 'activo', in: 'query', schema: { type: 'string', enum: ['true', 'false'] } },
          { name: 'search', in: 'query', schema: { type: 'string' } },
          { name: 'page', in: 'query', schema: { type: 'integer', default: 1 } },
          { name: 'limit', in: 'query', schema: { type: 'integer', default: 20 } },
        ],
        responses: { 200: { description: 'Listado paginado' } },
      },
      post: {
        tags: ['Usuarios'],
        summary: 'Crear usuario (ADMIN_IT)',
        responses: { 201: { description: 'Usuario creado' } },
      },
    },
    '/usuarios/technicians': {
      get: {
        tags: ['Usuarios'],
        summary: 'Listar tecnicos activos del equipo de IT (ADMIN_IT)',
        responses: { 200: { description: 'Listado de tecnicos de IT' } },
      },
    },
    '/usuarios/roles': {
      get: {
        tags: ['Usuarios'],
        summary: 'Catalogo de roles (ADMIN_IT)',
        responses: { 200: { description: 'Listado de roles' } },
      },
    },
    '/empleados': {
      get: {
        tags: ['Empleados'],
        summary: 'Listar empleados (ADMIN_IT)',
        parameters: [
          { name: 'search', in: 'query', schema: { type: 'string' } },
          { name: 'solo_it', in: 'query', schema: { type: 'string', enum: ['true', 'false'] } },
          { name: 'activo', in: 'query', schema: { type: 'string', enum: ['true', 'false'] } },
          { name: 'sin_usuario', in: 'query', schema: { type: 'string', enum: ['true', 'false'] } },
          { name: 'page', in: 'query', schema: { type: 'integer', default: 1 } },
          { name: 'limit', in: 'query', schema: { type: 'integer', default: 20 } },
        ],
        responses: { 200: { description: 'Listado paginado' } },
      },
      post: {
        tags: ['Empleados'],
        summary: 'Crear empleado (ADMIN_IT)',
        responses: { 201: { description: 'Empleado creado' } },
      },
    },
    '/empleados/para-usuario': {
      get: {
        tags: ['Empleados'],
        summary: 'Empleados activos sin cuenta, para el alta de usuarios (ADMIN_IT)',
        responses: { 200: { description: 'Listado de empleados disponibles' } },
      },
    },
    '/empleados/exportar-pdf': {
      get: {
        tags: ['Empleados'],
        summary: 'Exportar empleados filtrados a PDF y registrar en auditoria (todos los roles)',
        parameters: [
          { name: 'search', in: 'query', schema: { type: 'string' } },
          { name: 'solo_it', in: 'query', schema: { type: 'string', enum: ['true', 'false'] } },
          { name: 'activo', in: 'query', schema: { type: 'string', enum: ['true', 'false'] } },
        ],
        responses: {
          200: {
            description: 'PDF descargable',
            content: { 'application/pdf': { schema: { type: 'string', format: 'binary' } } },
          },
        },
      },
    },
    '/empleados/exportar-xlsx': {
      get: {
        tags: ['Empleados'],
        summary: 'Exportar empleados filtrados a XLSX y registrar en auditoria (todos los roles)',
        parameters: [
          { name: 'search', in: 'query', schema: { type: 'string' } },
          { name: 'solo_it', in: 'query', schema: { type: 'string', enum: ['true', 'false'] } },
          { name: 'activo', in: 'query', schema: { type: 'string', enum: ['true', 'false'] } },
        ],
        responses: {
          200: {
            description: 'Hoja de calculo descargable',
            content: {
              'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet': {
                schema: { type: 'string', format: 'binary' },
              },
            },
          },
        },
      },
    },
    '/empleados/{id}': {
      get: {
        tags: ['Empleados'],
        summary: 'Ficha de un empleado (ADMIN_IT)',
        parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'integer' } }],
        responses: { 200: { description: 'Empleado' }, 404: { description: 'No encontrado' } },
      },
      patch: {
        tags: ['Empleados'],
        summary: 'Editar empleado (ADMIN_IT)',
        parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'integer' } }],
        responses: { 200: { description: 'Empleado actualizado' } },
      },
      delete: {
        tags: ['Empleados'],
        summary: 'Dar de baja un empleado (ADMIN_IT)',
        parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'integer' } }],
        responses: { 200: { description: 'Empleado inactivo' } },
      },
    },
    '/catalogos/tickets': {
      get: {
        tags: ['Catalogos'],
        summary:
          'Catalogos dinamicos de tickets: estados, prioridades, categorias de equipo, estados operativos y roles',
        responses: {
          200: {
            description: 'Catalogos vigentes',
            content: {
              'application/json': {
                schema: {
                  type: 'object',
                  properties: {
                    data: {
                      type: 'object',
                      properties: {
                        estados: { type: 'array', items: { type: 'object' } },
                        prioridades: { type: 'array', items: { type: 'object' } },
                        categoriasEquipo: { type: 'array', items: { type: 'object' } },
                        estadosOperativos: { type: 'array', items: { type: 'object' } },
                        roles: { type: 'array', items: { type: 'object' } },
                      },
                    },
                  },
                },
              },
            },
          },
        },
      },
    },
    '/departamentos': {
      get: {
        tags: ['Catalogos'],
        summary: 'Listar departamentos',
        responses: { 200: { description: 'Listado' } },
      },
      post: {
        tags: ['Catalogos'],
        summary: 'Crear departamento (ADMIN_IT)',
        responses: { 201: { description: 'Departamento creado' } },
      },
    },
    '/categorias': {
      get: {
        tags: ['Catalogos'],
        summary: 'Listar categorias de problema',
        responses: { 200: { description: 'Listado' } },
      },
      post: {
        tags: ['Catalogos'],
        summary: 'Crear categoria (ADMIN_IT)',
        responses: { 201: { description: 'Categoria creada' } },
      },
    },
    '/equipos/para-tickets': {
      get: {
        tags: ['Equipos'],
        summary:
          'Catalogo de equipos activos para crear tickets (incluye departamento para el buscador)',
        responses: {
          200: {
            description: 'Listado de opciones',
            content: {
              'application/json': {
                schema: {
                  type: 'object',
                  properties: {
                    data: {
                      type: 'array',
                      items: { $ref: '#/components/schemas/TicketAssetOption' },
                    },
                  },
                },
              },
            },
          },
        },
      },
    },
    '/equipos/{id}': {
      get: {
        tags: ['Equipos'],
        summary: 'Ficha de un equipo (ADMIN_IT o TECNICO_IT)',
        parameters: [
          { name: 'id', in: 'path', required: true, schema: { type: 'integer' } },
        ],
        responses: {
          200: {
            description: 'Ficha del equipo con responsable y centro de costo',
            content: {
              'application/json': { schema: { $ref: '#/components/schemas/Asset' } },
            },
          },
        },
      },
    },
    '/equipos/{id}/historial': {
      get: {
        tags: ['Equipos'],
        summary: 'Historial de tickets del equipo (ADMIN_IT o TECNICO_IT)',
        parameters: [
          { name: 'id', in: 'path', required: true, schema: { type: 'integer' } },
        ],
        responses: { 200: { description: 'Historial del equipo' } },
      },
    },
    '/equipos': {
      get: {
        tags: ['Equipos'],
        summary: 'Listar equipos (ADMIN_IT o TECNICO_IT)',
        parameters: [
          { name: 'id_departamento', in: 'query', schema: { type: 'integer' } },
          { name: 'categoria', in: 'query', schema: { type: 'string' } },
          { name: 'estado_operativo', in: 'query', schema: { type: 'string' } },
          { name: 'activo', in: 'query', schema: { type: 'string', enum: ['true', 'false'] } },
          { name: 'search', in: 'query', schema: { type: 'string' } },
          { name: 'page', in: 'query', schema: { type: 'integer', default: 1 } },
          { name: 'limit', in: 'query', schema: { type: 'integer', default: 20 } },
        ],
        responses: {
          200: {
            description: 'Listado paginado con responsable y centro de costo',
            content: {
              'application/json': {
                schema: {
                  type: 'object',
                  properties: {
                    data: {
                      type: 'array',
                      items: { $ref: '#/components/schemas/Asset' },
                    },
                  },
                },
              },
            },
          },
        },
      },
      post: {
        tags: ['Equipos'],
        summary: 'Crear equipo con responsable opcional (ADMIN_IT)',
        requestBody: {
          required: true,
          content: {
            'application/json': { schema: { $ref: '#/components/schemas/CreateAssetRequest' } },
          },
        },
        responses: {
          201: {
            description: 'Equipo creado',
            content: {
              'application/json': { schema: { $ref: '#/components/schemas/Asset' } },
            },
          },
          409: { description: 'Codigo de activo duplicado o empleado inactivo' },
        },
      },
    },
    '/tickets': {
      get: {
        tags: ['Tickets'],
        summary: 'Listar tickets segun el rol',
        parameters: [
          { name: 'estado', in: 'query', schema: { type: 'string' } },
          { name: 'prioridad', in: 'query', schema: { type: 'string' } },
          { name: 'id_departamento', in: 'query', schema: { type: 'integer' } },
          { name: 'search', in: 'query', schema: { type: 'string' } },
          { name: 'desde', in: 'query', schema: { type: 'string', format: 'date' } },
          { name: 'hasta', in: 'query', schema: { type: 'string', format: 'date' } },
          { name: 'page', in: 'query', schema: { type: 'integer', default: 1 } },
          { name: 'limit', in: 'query', schema: { type: 'integer', default: 20 } },
        ],
        responses: { 200: { description: 'Listado paginado' } },
      },
      post: {
        tags: ['Tickets'],
        summary: 'Crear ticket con evidencia opcional (ADMIN_IT o SOLICITANTE)',
        requestBody: {
          required: true,
          content: {
            'multipart/form-data': {
              schema: { $ref: '#/components/schemas/CreateTicketRequest' },
            },
          },
        },
        responses: { 201: { description: 'Ticket creado' }, 422: { description: 'Datos invalidos' } },
      },
    },
    '/tickets/resumen': {
      get: {
        tags: ['Tickets'],
        summary: 'Resumen de tickets del usuario autenticado',
        responses: { 200: { description: 'Conteos por estado' } },
      },
    },
    '/tickets/actividad': {
      get: {
        tags: ['Tickets'],
        summary: 'Fecha de ultima actualizacion del sistema y de Administracion',
        responses: { 200: { description: 'Actividad del sistema' } },
      },
    },
    '/tickets/{id}': {
      get: {
        tags: ['Tickets'],
        summary: 'Detalle de ticket con adjuntos e historial',
        parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'integer' } }],
        responses: { 200: { description: 'Detalle' }, 404: { description: 'No encontrado' } },
      },
      delete: {
        tags: ['Tickets'],
        summary: 'Dar de baja un ticket con auditoria previa (los tres roles)',
        description:
          'Baja logica a CANCELADO. El solicitante solo puede borrar sus tickets abiertos o ' +
          'asignados; el tecnico solo el ticket asignado en atencion; el administrador cualquier ticket.',
        parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'integer' } }],
        responses: {
          204: { description: 'Ticket dado de baja' },
          403: { description: 'Sin permisos sobre el ticket' },
          409: { description: 'Estado no permite la baja' },
        },
      },
    },
    '/tickets/{id}/asignar': {
      patch: {
        tags: ['Tickets'],
        summary: 'Asignar tecnico (ADMIN_IT)',
        parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'integer' } }],
        requestBody: {
          required: true,
          content: {
            'application/json': {
              schema: {
                type: 'object',
                required: ['id_tecnico_asignado'],
                properties: {
                  id_tecnico_asignado: { type: 'integer' },
                  observacion: { type: 'string' },
                },
              },
            },
          },
        },
        responses: { 200: { description: 'Ticket asignado' } },
      },
    },
    '/tickets/{id}/estado': {
      patch: {
        tags: ['Tickets'],
        summary: 'Cambiar estado del ticket',
        parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'integer' } }],
        requestBody: {
          required: true,
          content: {
            'application/json': {
              schema: {
                type: 'object',
                required: ['estado'],
                properties: {
                  estado: { type: 'string' },
                  observacion: { type: 'string' },
                },
              },
            },
          },
        },
        responses: { 200: { description: 'Estado actualizado' }, 409: { description: 'Transicion invalida' } },
      },
    },
    '/tickets/{id}/notas': {
      post: {
        tags: ['Tickets'],
        summary: 'Agregar nota tecnica al kardex (ADMIN_IT o tecnico asignado)',
        parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'integer' } }],
        responses: { 200: { description: 'Nota registrada' } },
      },
    },
    '/tickets/{id}/adjuntos': {
      post: {
        tags: ['Tickets'],
        summary: 'Adjuntar evidencia fotografica',
        parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'integer' } }],
        requestBody: {
          required: true,
          content: {
            'multipart/form-data': {
              schema: {
                type: 'object',
                properties: { imagen: { type: 'string', format: 'binary' } },
              },
            },
          },
        },
        responses: { 201: { description: 'Adjunto registrado' } },
      },
    },
    '/encuestas/{id_ticket}': {
      get: {
        tags: ['Encuestas'],
        summary: 'Consultar encuesta de un ticket',
        parameters: [
          { name: 'id_ticket', in: 'path', required: true, schema: { type: 'integer' } },
        ],
        responses: { 200: { description: 'Encuesta' }, 404: { description: 'Sin encuesta' } },
      },
      post: {
        tags: ['Encuestas'],
        summary: 'Responder encuesta y cerrar el ticket (SOLICITANTE)',
        parameters: [
          { name: 'id_ticket', in: 'path', required: true, schema: { type: 'integer' } },
        ],
        requestBody: {
          required: true,
          content: {
            'application/json': { schema: { $ref: '#/components/schemas/SurveyRequest' } },
          },
        },
        responses: { 201: { description: 'Encuesta registrada' }, 409: { description: 'Ticket no resuelto' } },
      },
    },
    '/reportes/exportar-csv': {
      get: {
        tags: ['Reportes'],
        summary: 'Descargar informe general en CSV (ADMIN_IT)',
        responses: {
          200: {
            description: 'Archivo CSV',
            content: {
              'text/csv': { schema: { type: 'string', format: 'binary' } },
            },
          },
        },
      },
    },
    '/reportes/dashboard': {
      get: {
        tags: ['Reportes'],
        summary: 'Resumen general del dashboard (ADMIN_IT)',
        responses: { 200: { description: 'Indicadores' } },
      },
    },
    '/reportes/por-estado': {
      get: {
        tags: ['Reportes'],
        summary: 'Tickets agrupados por estado',
        responses: { 200: { description: 'Datos' } },
      },
    },
    '/reportes/top-equipos': {
      get: {
        tags: ['Reportes'],
        summary: 'Equipos con mas fallas',
        parameters: [{ name: 'limit', in: 'query', schema: { type: 'integer', default: 10 } }],
        responses: { 200: { description: 'Datos' } },
      },
    },
    '/reportes/tiempos-resolucion': {
      get: {
        tags: ['Reportes'],
        summary: 'Tiempos promedio de resolucion por tecnico y categoria',
        responses: { 200: { description: 'Datos' } },
      },
    },
    '/reportes/satisfaccion': {
      get: {
        tags: ['Reportes'],
        summary: 'Resumen y distribucion de satisfaccion',
        responses: { 200: { description: 'Datos' } },
      },
    },
    '/reportes/tendencia': {
      get: {
        tags: ['Reportes'],
        summary: 'Tendencia de tickets creados y atendidos',
        parameters: [{ name: 'dias', in: 'query', schema: { type: 'integer', default: 30 } }],
        responses: { 200: { description: 'Datos' } },
      },
    },
    '/notificaciones': {
      get: {
        tags: ['Notificaciones'],
        summary: 'Lista de notificaciones del usuario autenticado',
        parameters: [{ name: 'limit', in: 'query', schema: { type: 'integer', default: 30 } }],
        responses: { 200: { description: 'Notificaciones y conteo de no leidas' } },
      },
    },
    '/notificaciones/leidas': {
      patch: {
        tags: ['Notificaciones'],
        summary: 'Marcar todas las notificaciones como leidas',
        responses: { 200: { description: 'Numero de notificaciones actualizadas' } },
      },
    },
    '/notificaciones/{id}/leida': {
      patch: {
        tags: ['Notificaciones'],
        summary: 'Marcar una notificacion como leida',
        parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'integer' } }],
        responses: { 200: { description: 'Notificacion actualizada' }, 404: { description: 'No encontrada' } },
      },
    },
    '/auditoria': {
      get: {
        tags: ['Auditoria'],
        summary: 'Historial paginado de acciones y eliminaciones (solo ADMIN_IT)',
        description:
          'Incluye eliminaciones de usuarios, tecnicos y administradores, ademas de altas, ' +
          'ediciones, cambios de rol/estado, asignaciones, inicios de sesion y exportaciones ' +
          'de empleados en PDF/Excel realizadas por cualquier rol.',
        parameters: [
          { name: 'desde', in: 'query', schema: { type: 'string', format: 'date' } },
          { name: 'hasta', in: 'query', schema: { type: 'string', format: 'date' } },
          {
            name: 'rol',
            in: 'query',
            schema: { type: 'string', enum: ['ADMIN_IT', 'TECNICO_IT', 'SOLICITANTE'] },
          },
          { name: 'id_usuario_actor', in: 'query', schema: { type: 'integer' } },
          {
            name: 'entidad',
            in: 'query',
            schema: {
              type: 'string',
              enum: ['Ticket', 'Equipo', 'Empleado', 'Usuario', 'Departamento', 'Categoria', 'Encuesta', 'Sesion'],
            },
          },
          { name: 'accion', in: 'query', schema: { type: 'string', example: 'ELIMINAR' } },
          { name: 'solo_eliminaciones', in: 'query', schema: { type: 'string', enum: ['true', 'false'] } },
          { name: 'search', in: 'query', schema: { type: 'string' } },
          { name: 'page', in: 'query', schema: { type: 'integer', default: 1 } },
          { name: 'limit', in: 'query', schema: { type: 'integer', default: 20 } },
        ],
        responses: {
          200: {
            description: 'Historial paginado',
            content: {
              'application/json': {
                schema: {
                  type: 'object',
                  properties: {
                    data: {
                      type: 'array',
                      items: { $ref: '#/components/schemas/AuditoriaEvento' },
                    },
                    meta: {
                      type: 'object',
                      properties: {
                        page: { type: 'integer' },
                        limit: { type: 'integer' },
                        total: { type: 'integer' },
                        totalPages: { type: 'integer' },
                      },
                    },
                  },
                },
              },
            },
          },
          403: { description: 'Rol sin permisos' },
        },
      },
    },
    '/health': {
      get: {
        tags: ['Auth'],
        summary: 'Estado del servicio y la base de datos',
        security: [],
        responses: { 200: { description: 'Servicio operativo' }, 503: { description: 'Servicio degradado' } },
      },
    },
  },
};
