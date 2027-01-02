import { useEffect, useRef, useState } from 'react';
import { Text, View } from 'react-native';
import { router, usePathname } from 'expo-router';
import { Botao, Texto, Titulo } from './ui';
import { Gaveta } from './Gaveta';
import { Medalha, Moedas } from './conquistas';
import { conferirConquistas, esquecerConquistas, marcarVistas, useConquistas } from '../lib/conquistas';
import { useTheme } from '../theme';
import { tr } from '../lib/idioma';

/**
 * Aviso de conquista liberada, por cima de qualquer tela. Fica no layout principal.
 * Mais de uma de uma vez (ou a primeira abertura) vira um resumo só.
 */
export function AvisoConquista() {
  const { cores, fonts } = useTheme();
  const dados = useConquistas();
  const caminho = usePathname();
  const [aberta, setAberta] = useState(false);
  const [grupo, setGrupo] = useState(null); // { lista, primeira }: fica até a gaveta terminar de fechar
  const destino = useRef(null);

  useEffect(() => {
    conferirConquistas();
    return esquecerConquistas;
  }, []);

  // Não interrompe o Rewind nem quem está preenchendo um registro
  const ocupada = caminho.startsWith('/rewind/') || caminho.startsWith('/registro/') || caminho === '/semana';
  const novas = dados?.conquistas.filter((c) => c.new) || [];
  const quantas = novas.length;
  useEffect(() => {
    if (!quantas || grupo || ocupada) return;
    setGrupo({ lista: novas, primeira: dados.primeira });
    setAberta(true);
  }, [quantas, grupo, ocupada]);

  function fechar(para) {
    destino.current = para || null;
    setAberta(false);
  }

  function sumiu() {
    marcarVistas(grupo.lista.map((c) => c.id));
    setGrupo(null);
    if (destino.current && caminho !== destino.current) router.push(destino.current);
  }

  if (!grupo) return null;
  const { lista, primeira } = grupo;
  const uma = lista.length === 1 ? lista[0] : null;
  const total = lista.reduce((s, c) => s + c.coins, 0);
  const titulo = uma
    ? uma.nome
    : primeira
      ? tr('Você já tem {0} conquistas', lista.length)
      : tr('{0} conquistas liberadas', lista.length);

  return (
    <Gaveta visivel={aberta} rotulo={titulo} onFechar={() => fechar()} aoSumir={sumiu}>
      <View style={{ alignItems: 'center', gap: 8, paddingTop: 6 }}>
        {uma ? (
          <>
            <Medalha c={uma} tamanho={88} />
            <Text style={{ fontFamily: fonts.monoMedia, fontSize: 12, letterSpacing: 1.4, textTransform: 'uppercase', color: cores.textoSuave }}>{tr('Conquista liberada')}</Text>
          </>
        ) : null}
        <Titulo nivel={2} style={{ textAlign: 'center' }}>{titulo}</Titulo>
        {uma ? <Texto suave style={{ textAlign: 'center' }}>{uma.descricao}</Texto> : null}
        {uma ? null : (
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', gap: 12, paddingVertical: 10 }}>
            {lista.map((c) => <View key={c.id} accessible aria-label={c.nome}><Medalha c={c} tamanho={56} /></View>)}
          </View>
        )}
        <Moedas valor={total} mais tamanho={20} />
      </View>
      <Botao titulo={tr('Continuar')} variante="primario" onPress={() => fechar()} />
      {caminho === '/conquistas' ? null : <Botao titulo={tr('Ver conquistas')} onPress={() => fechar('/conquistas')} />}
    </Gaveta>
  );
}
