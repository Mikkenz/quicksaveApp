-- Quicksave App · 023_exportar_dados.sql
-- Versão 0.4.0: "Gerar arquivo" (Minha conta) passa a incluir o que entrou no app depois do 010:
-- horas por semana, jogos recusados e sugeridos, curtidas, reações, bloqueios e preferências de avisos.
-- Só troca a função que lê os dados da própria pessoa; nenhum dado é alterado.
-- Rodar no SQL Editor do projeto Supabase DO APP, depois do 022. Pode rodar de novo sem problema.

create or replace function public.export_my_data()
returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'gerado_em', now(),
    'perfil', (select to_jsonb(p) - 'role' from public.profiles p where p.id = auth.uid()),
    'dados_privados', (select jsonb_build_object('nascimento', pp.birth_date, 'email_responsavel', pp.guardian_email,
                                                 'autorizacao_responsavel', pp.guardian_consent_at,
                                                 'versao_termos', pp.terms_version, 'aceite_termos', pp.terms_accepted_at)
                         from public.profile_private pp where pp.id = auth.uid()),
    'email', (select u.email from auth.users u where u.id = auth.uid()),
    'registros', coalesce((select jsonb_agg(jsonb_build_object(
                    'jogo', g.name, 'igdb_id', l.game_id, 'status', l.status, 'plataforma', l.platform, 'nota', l.rating,
                    'horas', l.hours_played, 'review', l.review, 'spoiler', l.has_spoilers, 'visibilidade', l.visibility,
                    'inicio', l.started_at, 'fim', l.finished_at, 'precisao_do_fim', l.finished_precision, 'capa_escolhida', l.custom_cover, 'criado', l.created_at, 'atualizado', l.updated_at)
                    order by l.updated_at desc)
                  from public.logs l join public.games g on g.igdb_id = l.game_id where l.user_id = auth.uid()), '[]'::jsonb),
    'favoritos', coalesce((select jsonb_agg(jsonb_build_object('posicao', f.position, 'jogo', g.name) order by f.position)
                  from public.favorites f join public.games g on g.igdb_id = f.game_id where f.user_id = auth.uid()), '[]'::jsonb),
    'amigos', coalesce((select jsonb_agg(p.username)
                  from public.friendships f
                  join public.profiles p on p.id = case when f.requester = auth.uid() then f.addressee else f.requester end
                 where f.status = 'accepted' and (f.requester = auth.uid() or f.addressee = auth.uid())), '[]'::jsonb),
    'grupos', coalesce((select jsonb_agg(jsonb_build_object('grupo', gr.name, 'situacao', m.status))
                  from public.group_members m join public.groups gr on gr.id = m.group_id where m.user_id = auth.uid()), '[]'::jsonb),
    'comentarios', coalesce((select jsonb_agg(jsonb_build_object('texto', c.body, 'spoiler', c.has_spoilers, 'em', c.created_at) order by c.id)
                  from public.event_comments c where c.user_id = auth.uid()), '[]'::jsonb),
    'comunidades', coalesce((select jsonb_agg(jsonb_build_object('comunidade', c.name, 'papel', m.role))
                  from public.community_members m join public.communities c on c.id = m.community_id where m.user_id = auth.uid()), '[]'::jsonb),
    'topicos', coalesce((select jsonb_agg(jsonb_build_object('titulo', p.title, 'texto', p.body, 'em', p.created_at) order by p.id)
                  from public.community_posts p where p.user_id = auth.uid()), '[]'::jsonb),
    'respostas', coalesce((select jsonb_agg(jsonb_build_object('texto', r.body, 'em', r.created_at) order by r.id)
                  from public.community_replies r where r.user_id = auth.uid()), '[]'::jsonb),
    'horas_por_semana', coalesce((select jsonb_agg(jsonb_build_object('jogo', g.name, 'semana', w.week_start,
                    'horas_no_comeco', w.hours_start, 'horas_no_fim', w.hours_end) order by w.week_start desc, g.name)
                  from public.weekly_hours w join public.games g on g.igdb_id = w.game_id where w.user_id = auth.uid()), '[]'::jsonb),
    'historico_de_horas', coalesce((select jsonb_agg(jsonb_build_object('jogo', g.name, 'mudanca', h.delta, 'em', h.changed_at) order by h.id)
                  from public.hours_history h join public.games g on g.igdb_id = h.game_id where h.user_id = auth.uid()), '[]'::jsonb),
    'semanas_respondidas', coalesce((select jsonb_agg(jsonb_build_object('semana', w.week_start, 'resposta', w.status) order by w.week_start desc)
                  from public.weekly_checkins w where w.user_id = auth.uid()), '[]'::jsonb),
    'jogos_recusados', coalesce((select jsonb_agg(jsonb_build_object('jogo', g.name, 'em', s.passed_at) order by s.passed_at desc)
                  from public.suggestion_passes s join public.games g on g.igdb_id = s.game_id where s.user_id = auth.uid()), '[]'::jsonb),
    'jogos_sugeridos', coalesce((select jsonb_agg(jsonb_build_object('jogo', g.name, 'em', s.seen_at) order by s.seen_at desc)
                  from public.suggestion_seen s join public.games g on g.igdb_id = s.game_id where s.user_id = auth.uid()), '[]'::jsonb),
    'reacoes', coalesce((select jsonb_agg(jsonb_build_object('reacao', x.kind, 'atividade_de', p.username, 'jogo', g.name, 'em', x.created_at) order by x.created_at desc)
                  from public.event_reactions x
                  join public.events e on e.id = x.event_id
                  left join public.profiles p on p.id = e.user_id
                  left join public.games g on g.igdb_id = e.game_id where x.user_id = auth.uid()), '[]'::jsonb),
    'reviews_curtidas', coalesce((select jsonb_agg(jsonb_build_object('review_de', p.username, 'jogo', g.name, 'em', x.created_at) order by x.created_at desc)
                  from public.review_likes x
                  left join public.profiles p on p.id = x.owner_id
                  left join public.games g on g.igdb_id = x.game_id where x.user_id = auth.uid()), '[]'::jsonb),
    'topicos_curtidos', coalesce((select jsonb_agg(jsonb_build_object('topico', p.title, 'em', x.created_at) order by x.created_at desc)
                  from public.post_likes x join public.community_posts p on p.id = x.post_id where x.user_id = auth.uid()), '[]'::jsonb),
    'respostas_curtidas', coalesce((select jsonb_agg(jsonb_build_object('no_topico', p.title, 'em', x.created_at) order by x.created_at desc)
                  from public.reply_likes x
                  join public.community_replies r on r.id = x.reply_id
                  join public.community_posts p on p.id = r.post_id where x.user_id = auth.uid()), '[]'::jsonb),
    'pessoas_bloqueadas', coalesce((select jsonb_agg(jsonb_build_object('pessoa', p.username, 'em', b.created_at) order by b.created_at desc)
                  from public.blocks b join public.profiles p on p.id = b.blocked where b.blocker = auth.uid()), '[]'::jsonb),
    'preferencias_de_avisos', (select to_jsonb(n) - 'user_id' from public.notification_prefs n where n.user_id = auth.uid())
  )
  where auth.uid() is not null;
$$;

revoke all on function public.export_my_data() from public, anon;
grant execute on function public.export_my_data() to authenticated;

notify pgrst, 'reload schema';
