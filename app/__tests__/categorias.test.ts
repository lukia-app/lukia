import { agruparCategorias } from '../src/categorias';

test('agruparCategorias deja 6 y junta el resto en Otros, al final', () => {
  const filas = ['A', 'B', 'Otros', 'C', 'D', 'E', 'F', 'G'].map((categoria, i) => ({ categoria, centimos: 800 - i * 100 }));
  expect(agruparCategorias(filas)).toEqual([
    { categoria: 'A', centimos: 800 },
    { categoria: 'B', centimos: 700 },
    { categoria: 'C', centimos: 500 },
    { categoria: 'D', centimos: 400 },
    { categoria: 'E', centimos: 300 },
    { categoria: 'F', centimos: 200 },
    { categoria: 'Otros', centimos: 600 + 100 },
  ]);
});

test('agruparCategorias no inventa Otros si no hay resto', () => {
  expect(agruparCategorias([{ categoria: 'A', centimos: 100 }])).toEqual([{ categoria: 'A', centimos: 100 }]);
  expect(agruparCategorias([])).toEqual([]);
});
