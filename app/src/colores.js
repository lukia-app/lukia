// Colores aprobados en la sesión 1 (mapa, sección 9). Es .js porque también lo lee tailwind.config.js.
const colores = {
  oscuro: {
    fondo: '#0C0D22', tarjeta: '#15172E', alta: '#1D2040', borde: '#2A2D4D',
    texto: '#F4F2FF', suave: '#A6A3C4', principal: '#7C3AED', 'sobre-principal': '#FFFFFF', brillo: '#C4B5FD',
    entra: '#34D399', sale: '#FB7185', aviso: '#FBBF24', 'aviso-fondo': 'rgba(251,191,36,0.12)', 'aviso-borde': 'rgba(251,191,36,0.4)',
    barra: '#11122A', hero: '#241B52', glow: 'rgba(124,58,237,0.45)', velo: 'rgba(5,6,20,0.7)',
  },
  claro: {
    fondo: '#F6F5FB', tarjeta: '#FFFFFF', alta: '#EFEDF8', borde: '#E4E1F0',
    texto: '#14152B', suave: '#5B5878', principal: '#6D28D9', 'sobre-principal': '#FFFFFF', brillo: '#6D28D9',
    entra: '#047857', sale: '#BE123C', aviso: '#92400E', 'aviso-fondo': '#FEF3C7', 'aviso-borde': '#FCD34D',
    barra: '#FFFFFF', hero: '#EDE7FF', glow: 'rgba(109,40,217,0.25)', velo: 'rgba(20,21,43,0.45)',
  },
};

// Torta por categoría, de la más grande a la más chica; el gris (último) es para "Otros".
// Va aparte porque no son clases de NativeWind: se usan directo en el SVG.
const torta = {
  oscuro: ['#A78BFA', '#38BDF8', '#F472B6', '#FBBF24', '#FB923C', '#818CF8', '#64748B'],
  claro: ['#7C3AED', '#0284C7', '#DB2777', '#D97706', '#EA580C', '#4F46E5', '#64748B'],
};

module.exports = { colores, torta };
