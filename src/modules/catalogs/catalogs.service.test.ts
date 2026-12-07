import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('../../config/database', () => ({
  query: vi.fn(),
  queryOne: vi.fn(),
}));

import { query } from '../../config/database';
import { getTicketCatalog } from './catalogs.service';

const mockQuery = vi.mocked(query);

describe('catalogo unificado de tickets', () => {
  beforeEach(() => mockQuery.mockReset());

  it('devuelve los catalogos de SQL en un solo objeto', async () => {
    mockQuery
      .mockResolvedValueOnce([
        {
          clave: 'ABIERTO',
          etiqueta: 'Abierto',
          color: '#1B4965',
          orden: 1,
          activo: true,
        },
      ] as never)
      .mockResolvedValueOnce([
        {
          clave: 'MEDIA',
          etiqueta: 'Media',
          color: '#1B4965',
          orden: 2,
          es_predeterminada: true,
          activo: true,
        },
      ] as never)
      .mockResolvedValueOnce([
        { id: 1, nombre: 'PC', orden: 1, activo: true },
      ] as never)
      .mockResolvedValueOnce([
        {
          clave: 'OPERATIVO',
          etiqueta: 'Operativo',
          color: null,
          orden: 1,
          activo: true,
        },
      ] as never)
      .mockResolvedValueOnce([
        { id: 1, clave: 'ADMIN_IT', etiqueta: 'Administrador de IT' },
      ] as never);

    const catalog = await getTicketCatalog();

    expect(mockQuery).toHaveBeenCalledTimes(5);
    expect(catalog.estados[0].clave).toBe('ABIERTO');
    expect(catalog.prioridades[0].es_predeterminada).toBe(true);
    expect(catalog.categoriasEquipo[0].nombre).toBe('PC');
    expect(catalog.estadosOperativos[0].clave).toBe('OPERATIVO');
    expect(catalog.roles[0].clave).toBe('ADMIN_IT');
  });
});
