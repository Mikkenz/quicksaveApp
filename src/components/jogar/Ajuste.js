import { useState } from 'react';
import { View } from 'react-native';
import { Botao, LinkTexto, Rotulo, Titulo } from '../ui';
import { SeletorJogos } from '../SeletorJogos';
import { AJUSTES, VISAO } from '../../lib/jogar';
import { tr } from '../../lib/idioma';
import { Escolhas } from './Escolhas';

/** Depois de recusar todos os cartões: o que não encaixou, para acertar melhor os próximos cinco. */
export function Ajuste({ inicial, onConcluir, onMudar, onDesfazer }) {
  const [a, setA] = useState(inicial);
  return (
    <View style={{ gap: 16 }}>
      <Titulo nivel={2}>{tr('O que não encaixou?')}</Titulo>
      <Escolhas opcoes={AJUSTES} valor={a.ajustes} onChange={(v) => setA({ ...a, ajustes: v })} rotulo={tr('O que não encaixou?')} maximo={AJUSTES.length} />
      <Rotulo>{tr('Como você prefere ver o jogo')}</Rotulo>
      <Escolhas opcoes={VISAO} valor={a.visao} onChange={(v) => setA({ ...a, visao: v })} rotulo={tr('Como você prefere ver o jogo')} />
      <SeletorJogos
        valor={a.parecido ? [a.parecido] : []}
        onChange={(v) => setA({ ...a, parecido: v[0] || null })}
        maximo={1}
        rotulo={tr('Parecido com')}
        placeholder={tr('Buscar um jogo')}
        acao={tr('Escolher')}
      />
      <Botao titulo={tr('Ver mais 5')} variante="destaque" onPress={() => onConcluir(a)} />
      <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
        <LinkTexto titulo={tr('Desfazer')} onPress={onDesfazer} />
        <LinkTexto titulo={tr('Mudar respostas')} onPress={onMudar} />
      </View>
    </View>
  );
}
