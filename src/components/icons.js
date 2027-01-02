import Svg, { Circle, Path } from 'react-native-svg';

// Ícones de traço desenhados à mão (iguais aos do mockup)
function Base({ cor, tamanho = 26, children }) {
  return (
    <Svg width={tamanho} height={tamanho} viewBox="0 0 24 24" fill="none" stroke={cor} strokeWidth={2.2} strokeLinecap="round" strokeLinejoin="round">
      {children}
    </Svg>
  );
}

export const IconeInicio = (p) => (
  <Base {...p}><Path d="M3 11l9-7 9 7v9a1 1 0 0 1-1 1h-5v-6h-6v6H4a1 1 0 0 1-1-1z" /></Base>
);
export const IconeBuscar = (p) => (
  <Base {...p}><Circle cx="11" cy="11" r="7" /><Path d="M20 20l-4-4" /></Base>
);
export const IconeRegistrar = (p) => (
  <Base {...p}><Circle cx="12" cy="12" r="9" /><Path d="M12 8v8M8 12h8" /></Base>
);
export const IconeAmigos = (p) => (
  <Base {...p}><Circle cx="9" cy="8" r="3.5" /><Path d="M2.5 20c0-3.6 2.9-6 6.5-6s6.5 2.4 6.5 6M16 4.5a3.5 3.5 0 0 1 0 7M18 14c2.2.6 3.5 2.6 3.5 6" /></Base>
);
export const IconePerfil = (p) => (
  <Base {...p}><Circle cx="12" cy="8" r="4" /><Path d="M4 21c0-4.4 3.6-7 8-7s8 2.6 8 7" /></Base>
);
export const IconeVoltar = (p) => (
  <Base {...p}><Path d="M15 5l-7 7 7 7" /></Base>
);
export const IconeSino = (p) => (
  <Base {...p}><Path d="M6 16V11a6 6 0 0 1 12 0v5l1.5 2h-15zM10 20.5a2.2 2.2 0 0 0 4 0" /></Base>
);
export const IconeCoracao = (p) => (
  <Base {...p}><Path d="M12 20s-7.5-4.6-7.5-10A4.3 4.3 0 0 1 12 7.4 4.3 4.3 0 0 1 19.5 10c0 5.4-7.5 10-7.5 10z" /></Base>
);
export const IconeMarcador = (p) => (
  <Base {...p}><Path d="M7 3.5h10v17l-5-3.6-5 3.6z" /></Base>
);
export const IconeTrofeu = (p) => (
  <Base {...p}><Path d="M8 4h8v5a4 4 0 0 1-8 0zM8 6H4.5a3 3 0 0 0 3.5 4M16 6h3.5a3 3 0 0 1-3.5 4M12 13v4M8.5 20.5h7M9.5 17h5" /></Base>
);
export const IconeComentario = (p) => (
  <Base {...p}><Path d="M4 5h16v11H9l-5 4z" /></Base>
);
export const IconeComunidades = (p) => (
  <Base {...p}><Path d="M3 5h12v8H8l-4 3.5V13H3zM15 9h6v7h-1v3l-3.5-3H11v-3" /></Base>
);
export const IconeBandeira = (p) => (
  <Base {...p}><Path d="M5 21V4M5 4h11l-2 4 2 4H5" /></Base>
);
export const IconeOlhoFechado = (p) => (
  <Base {...p}><Path d="M3 3l18 18M10.6 6.2A9.8 9.8 0 0 1 12 6c5.5 0 9 6 9 6a16 16 0 0 1-2.9 3.6M6.5 7.6C4.3 9.2 3 12 3 12s3.5 6 9 6a8.7 8.7 0 0 0 4.1-1M9.9 10a3 3 0 0 0 4.1 4.1" /></Base>
);
export const IconeGrupo = (p) => (
  <Base {...p}><Circle cx="12" cy="7.5" r="3" /><Circle cx="5.5" cy="10" r="2.2" /><Circle cx="18.5" cy="10" r="2.2" /><Path d="M7 20c0-3 2.2-5 5-5s5 2 5 5M2 18.5c0-2 1.4-3.4 3.5-3.4M22 18.5c0-2-1.4-3.4-3.5-3.4" /></Base>
);
export const IconePlay = (p) => (
  <Base {...p}><Path d="M8 5.5v13l10.5-6.5z" /></Base>
);
export const IconeCadeado = (p) => (
  <Base {...p}><Path d="M6 11h12v9H6zM8.5 11V8a3.5 3.5 0 0 1 7 0v3" /></Base>
);
export const IconeAvancar = (p) => (
  <Base {...p}><Path d="M9 5l7 7-7 7" /></Base>
);
export const IconeFiltro = (p) => (
  <Base {...p}><Path d="M4 7h9M19 7h1M4 17h1M11 17h9" /><Circle cx="16" cy="7" r="2.6" /><Circle cx="8" cy="17" r="2.6" /></Base>
);
export const IconeCalendario = (p) => (
  <Base {...p}><Path d="M4 6h16v14H4zM4 10.5h16M8 3v4M16 3v4" /></Base>
);
export const IconePredio = (p) => (
  <Base {...p}><Path d="M3 21h18M5 21V4h9v17M14 9h5v12M8 8h3M8 12h3M8 16h3" /></Base>
);
export const IconeFechar = (p) => (
  <Base {...p}><Path d="M6 6l12 12M18 6L6 18" /></Base>
);
export const IconeEditar = (p) => (
  <Base {...p}><Path d="M4 20l1-4.5L16.5 4l3.5 3.5L8.5 19zM14 6.5L17.5 10" /></Base>
);
export const IconeLista = (p) => (
  <Base {...p}><Path d="M4 6h16M4 12h9M4 18h9M18 13v8M14 17h8" /></Base>
);
export const IconeLink = (p) => (
  <Base {...p}><Path d="M10 14a4 4 0 0 0 5.7 0l3.1-3.1a4 4 0 0 0-5.7-5.7L12 6.3M14 10a4 4 0 0 0-5.7 0l-3.1 3.1a4 4 0 0 0 5.7 5.7l1.1-1.1" /></Base>
);
export const IconeImagem = (p) => (
  <Base {...p}><Path d="M7 3h10a1 1 0 0 1 1 1v16a1 1 0 0 1-1 1H7a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1zM6 16l4-4 3 3 2-2 3 3" /><Circle cx="13.5" cy="8" r="1.3" /></Base>
);
export const IconeMoeda = (p) => (
  <Base {...p}><Circle cx="12" cy="12" r="9" /><Path d="M12 7.5l4 4.5-4 4.5L8 12z" /></Base>
);
export const IconePrateleira = (p) => (
  <Base {...p}><Path d="M3 20h18M5 20V6h4v14M9 9h4v11M14.2 9.3l3.6-1 3 11.2" /></Base>
);
export const IconeRelogio = (p) => (
  <Base {...p}><Circle cx="12" cy="12" r="9" /><Path d="M12 7v5l3.5 2" /></Base>
);
export const IconeFormas = (p) => (
  <Base {...p}><Path d="M12 3l4.5 7.5h-9zM13.5 14h7v7h-7z" /><Circle cx="6.5" cy="17.5" r="3.5" /></Base>
);
export const IconeControle = (p) => (
  <Base {...p}><Path d="M7 7h10a5 5 0 0 1 4.8 6.2l-.8 3.3a2.3 2.3 0 0 1-4 .9L15 15H9l-2 2.4a2.3 2.3 0 0 1-4-.9l-.8-3.3A5 5 0 0 1 7 7zM8 9.5v3M6.5 11h3M15.5 11h1.5" /></Base>
);
export const IconeCartucho = (p) => (
  <Base {...p}><Path d="M5 3h14v14h-2v4H7v-4H5zM8.5 6.5h7v6h-7zM10 21v-2M14 21v-2" /></Base>
);
export const IconeCerto = (p) => (
  <Base {...p}><Path d="M5 12.5l4.5 4.5L19 7.5" /></Base>
);
export const IconeAlfinete = ({ cheio, ...p }) => (
  <Base {...p}><Path d="M9 3.5h6M10 3.5v6L6.5 14h11L14 9.5v-6M12 14v6.5" fill={cheio ? p.cor : 'none'} /></Base>
);
export const IconeEnviar = (p) => (
  <Base {...p}><Path d="M12 20V5M5.5 11.5L12 5l6.5 6.5" /></Base>
);
