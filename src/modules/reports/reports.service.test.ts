import { describe, expect, it } from 'vitest';

import { csvCell, csvRow } from './reports.service';

describe('helpers del informe CSV', () => {
  it('escapa comas, comillas y saltos de linea', () => {
    expect(csvCell('Administracion')).toBe('Administracion');
    expect(csvCell('Soporte, TI')).toBe('"Soporte, TI"');
    expect(csvCell('Dijo "listo"')).toBe('"Dijo ""listo"""');
    expect(csvCell('linea 1\nlinea 2')).toBe('"linea 1\nlinea 2"');
  });

  it('deja celdas vacias para nulos y construye filas', () => {
    expect(csvCell(null)).toBe('');
    expect(csvCell(undefined)).toBe('');
    expect(csvRow(['Equipo', null, 3])).toBe('Equipo,,3');
  });
});
