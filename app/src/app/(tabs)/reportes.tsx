import { useCallback, useState } from 'react';
import { View } from 'react-native';
import { PieChart } from 'lucide-react-native';
import { agruparCategorias, mayorCategoria } from '../../categorias';
import { Pantalla, Tarjeta, Titulo } from '../../componentes/base';
import { Barras, Dona } from '../../componentes/Graficos';
import { Texto } from '../../componentes/Texto';
import { gastosPorCategoria, gastosPorDia } from '../../datos/db';
import { useRecargar } from '../../datos/sync';
import { formatearMonto } from '../../montos';
import { useTema } from '../../tema';

const MES = new Intl.DateTimeFormat('es-PE', { month: 'long' });

export default function Reportes() {
  const { c } = useTema();
  const [categorias, setCategorias] = useState<{ categoria: string; centimos: number }[]>([]);
  const [dias, setDias] = useState<number[]>([]);

  const cargar = useCallback(() => {
    setCategorias(agruparCategorias(gastosPorCategoria()));
    setDias(gastosPorDia());
  }, []);
  useRecargar(cargar);

  const hoy = new Date();
  const mes = MES.format(hoy);
  const total = categorias.reduce((s, f) => s + f.centimos, 0);

  if (total === 0) {
    return (
      <Pantalla conBarra>
        <Titulo>Reportes</Titulo>
        <Tarjeta className="items-center gap-3 p-6">
          <View className="h-14 w-14 items-center justify-center rounded-2xl bg-alta">
            <PieChart size={28} color={c.brillo} />
          </View>
          <Texto peso="negrita" className="text-base" accessibilityRole="header">
            ¿En qué se fue la plata?
          </Texto>
          <Texto tono="suave" className="text-center text-sm">
            Cuando tengas gastos este mes, aquí verás cuánto se fue en cada cosa y día por día.
          </Texto>
        </Tarjeta>
      </Pantalla>
    );
  }

  const mayor = mayorCategoria(categorias);
  const maximo = Math.max(1, ...dias);
  const diaMaximo = dias.indexOf(maximo) + 1;

  return (
    <Pantalla conBarra>
      <View>
        <Titulo>Reportes</Titulo>
        <Texto tono="suave" className="text-sm">
          {mes.charAt(0).toUpperCase() + mes.slice(1)}
        </Texto>
      </View>
      <Tarjeta className="gap-3 p-4">
        <Texto peso="negrita" className="text-base" accessibilityRole="header">
          ¿En qué se fue la plata?
        </Texto>
        <Dona categorias={categorias} />
        <Texto tono="suave" className="text-sm">
          Lo que más pesa:{' '}
          <Texto peso="negrita">
            {mayor.categoria.toLowerCase()}, {formatearMonto(mayor.centimos)}
          </Texto>
          .
        </Texto>
      </Tarjeta>
      <Tarjeta className="gap-3 p-4">
        <Texto peso="negrita" className="text-base" accessibilityRole="header">
          Día por día
        </Texto>
        <Barras dias={dias} hoy={hoy} />
        <Texto tono="suave" className="text-sm">
          El día que más gastaste fue el {diaMaximo}:{' '}
          <Texto peso="negrita" numeros>
            {formatearMonto(maximo)}
          </Texto>
          .
        </Texto>
      </Tarjeta>
    </Pantalla>
  );
}
