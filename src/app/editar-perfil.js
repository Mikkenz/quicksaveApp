import { useEffect, useState } from 'react';
import { View } from 'react-native';
import { router } from 'expo-router';
import { Aviso, Botao, Campo, Rotulo, Tela } from '../components/ui';
import { Cabecalho } from '../components/Cabecalho';
import { SeletorPlataformas } from '../components/SeletorPlataformas';
import { useAuth } from '../lib/auth';
import { minhasPlataformas } from '../lib/plataformas';
import { supabase } from '../lib/supabase';
import { tr } from '../lib/idioma';

export default function EditarPerfil() {
  const { perfil, sessao, recarregarPerfil } = useAuth();
  const [nome, setNome] = useState(perfil?.display_name || '');
  const [bio, setBio] = useState(perfil?.bio || '');
  const [plataformas, setPlataformas] = useState(perfil?.platforms || []);
  const [erro, setErro] = useState(null);
  const [salvando, setSalvando] = useState(false);

  // Lê de novo do banco: o card de sugestão também muda as plataformas
  useEffect(() => {
    if (!sessao?.user?.id) return;
    let ativo = true;
    minhasPlataformas(sessao.user.id).then((ids) => ativo && setPlataformas(ids));
    return () => {
      ativo = false;
    };
  }, [sessao?.user?.id]);

  async function salvar() {
    setErro(null);
    setSalvando(true);
    const { error } = await supabase
      .from('profiles')
      .update({ display_name: nome.trim() || null, bio: bio.trim() || null, platforms: plataformas.slice(0, 30) })
      .eq('id', sessao.user.id);
    setSalvando(false);
    if (error) {
      setErro(tr('Não foi possível salvar agora. Tente de novo.'));
      return;
    }
    await recarregarPerfil();
    router.back();
  }

  return (
    <Tela rodape>
      <Cabecalho titulo={tr('Editar perfil')} />
      <Campo rotulo={tr('Nome')} value={nome} onChangeText={setNome} maxLength={50} />
      <Campo rotulo={tr('Bio')} value={bio} onChangeText={setBio} maxLength={160} multiline dica={`${bio.length}/160`} />
      <View style={{ gap: 8 }}>
        <Rotulo>{tr('Minhas plataformas')}</Rotulo>
        <SeletorPlataformas valor={plataformas} onChange={setPlataformas} rotulo={tr('Minhas plataformas')} />
      </View>
      <Aviso>{erro}</Aviso>
      <View style={{ flex: 1 }} />
      <Botao titulo={tr('Salvar')} variante="destaque" onPress={salvar} carregando={salvando} />
    </Tela>
  );
}
