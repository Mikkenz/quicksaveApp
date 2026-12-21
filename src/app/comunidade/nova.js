import { useState } from 'react';
import { View } from 'react-native';
import { router } from 'expo-router';
import { Aviso, Botao, Campo, Rotulo, Tela } from '../../components/ui';
import { Cabecalho } from '../../components/Cabecalho';
import { useAuth } from '../../lib/auth';
import { EditorRegras } from '../../components/Regras';
import { criarComunidade, criarEndereco, textoDasRegras } from '../../lib/comunidades';
import { tr } from '../../lib/idioma';

export default function NovaComunidade() {
  const { menorDeIdade } = useAuth();
  const [nome, setNome] = useState('');
  const [endereco, setEndereco] = useState('');
  const [enderecoMexido, setEnderecoMexido] = useState(false);
  const [descricao, setDescricao] = useState('');
  const [regras, setRegras] = useState([]);
  const [erro, setErro] = useState(null);
  const [salvando, setSalvando] = useState(false);

  const enderecoFinal = enderecoMexido ? endereco : criarEndereco(nome);

  async function criar() {
    setErro(null);
    const limpo = criarEndereco(enderecoFinal);
    if (nome.trim().length < 3) return setErro(tr('O nome precisa ter pelo menos 3 letras.'));
    if (limpo.length < 3) return setErro(tr('O endereço precisa ter pelo menos 3 letras ou números.'));
    setSalvando(true);
    const r = await criarComunidade(nome.trim(), limpo, descricao.trim(), textoDasRegras(regras));
    setSalvando(false);
    if (r.erro) return setErro(r.erro);
    router.replace(`/comunidade/${r.dados}`);
  }

  if (menorDeIdade) {
    return (
      <Tela>
        <Cabecalho titulo={tr('Nova comunidade')} />
        <Aviso tipo="info">{tr('No beta, só maiores de 18 anos podem criar comunidades.')}</Aviso>
      </Tela>
    );
  }

  return (
    <Tela>
      <Cabecalho titulo={tr('Nova comunidade')} />
      <Campo rotulo={tr('Nome')} value={nome} onChangeText={setNome} maxLength={50} placeholder={tr('Ex.: Jogos de terror')} dica={`${nome.length}/50`} />
      <Campo
        rotulo={tr('Endereço')}
        value={enderecoFinal}
        onChangeText={(t) => {
          setEnderecoMexido(true);
          // Enquanto digita, deixa o hífen do fim (ele só some ao criar)
          setEndereco(
            t.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+/, '').slice(0, 36)
          );
        }}
        autoCapitalize="none"
        autoCorrect={false}
        maxLength={36}
        dica={`/comunidade/${enderecoFinal || 'endereco'}`}
      />
      <Campo rotulo={tr('Descrição (opcional)')} value={descricao} onChangeText={setDescricao} maxLength={300} multiline dica={`${descricao.length}/300`} />
      <View style={{ gap: 8 }}>
        <Rotulo>{tr('Regras')}</Rotulo>
        <EditorRegras valor={regras} onChange={setRegras} />
      </View>
      <Aviso>{erro}</Aviso>
      <View style={{ flex: 1 }} />
      <Botao titulo={tr('Criar comunidade')} variante="destaque" onPress={criar} carregando={salvando} />
    </Tela>
  );
}
