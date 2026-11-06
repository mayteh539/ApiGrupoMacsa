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
    { name: 'Catalogos', description: 'Departamentos y categorias' },
    { name: 'Equipos', description: 'Activos de la planta' },
    { name: 'Tickets', description: 'Ciclo de vida de los tickets' },
    { name: 'Encuestas', description: 'Encuesta de satisfaccion' },
    { name: 'Reportes', description: 'Indicadores y dashboards' },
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
          password: { type: 'string', example: 'Macsa2026!' },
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
      SurveyRequest: {
        type: 'object',
        required: ['soluciono_problema', 'nivel_satisfaccion'],
        properties: {
          soluciono_problema: { type: 'boolean' },
          nivel_satisfaccion: { type: 'integer', minimum: 1, maximum: 5 },
          comentarios: { type: 'string', nullable: true },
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
        summary: 'Listar tecnicos activos (ADMIN_IT)',
        responses: { 200: { description: 'Listado de tecnicos' } },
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
    '/equipos': {
      get: {
        tags: ['Equipos'],
        summary: 'Listar equipos',
        parameters: [
          { name: 'id_departamento', in: 'query', schema: { type: 'integer' } },
          { name: 'categoria', in: 'query', schema: { type: 'string' } },
          { name: 'search', in: 'query', schema: { type: 'string' } },
          { name: 'page', in: 'query', schema: { type: 'integer', default: 1 } },
          { name: 'limit', in: 'query', schema: { type: 'integer', default: 20 } },
        ],
        responses: { 200: { description: 'Listado paginado' } },
      },
      post: {
        tags: ['Equipos'],
        summary: 'Crear equipo (ADMIN_IT)',
        responses: { 201: { description: 'Equipo creado' } },
      },
    },
    '/tickets': {
      get: {
        tags: ['Tickets'],
        summary: 'Listar tickets segun el rol',
        parameters: [
          { name: 'estado', in: 'query', schema: { type: 'string' } },
          { name: 'prioridad', in: 'query', schema: { type: 'string' } },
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
        summary: 'Crear ticket con evidencia opcional',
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
    '/tickets/{id}': {
      get: {
        tags: ['Tickets'],
        summary: 'Detalle de ticket con adjuntos e historial',
        parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'integer' } }],
        responses: { 200: { description: 'Detalle' }, 404: { description: 'No encontrado' } },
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
        summary: 'Agregar nota al kardex',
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
    '/reportes/dashboard': {
      get: {
        tags: ['Reportes'],
        summary: 'Resumen general del dashboard',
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
