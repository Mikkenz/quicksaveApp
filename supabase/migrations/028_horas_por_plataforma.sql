-- Quicksave App · 028_horas_por_plataforma.sql
-- Um registro por jogo, com quantas plataformas a pessoa quiser e as horas de cada uma.
--   logs.platform_hours   [{ "id": 508, "name": "Switch 2", "hours": 7 }, ...], só quando há duas ou mais
--   logs.hours_played     continua sendo o total (perfil, Rewind, semana e feed usam esse número)
--   logs.platform         continua sendo a plataforma principal: a primeira da lista
-- Os registros que já existem não mudam.
-- Rodar no SQL Editor do projeto Supabase DO APP, depois do 027. Pode rodar de novo sem problema.
-- No fim há uma conferência numa tabela temporária: se algo não bater, dá erro.

alter table public.logs add column if not exists platform_hours jsonb;

-- ---------------------------------------------------------------
-- Mantém o total e a plataforma principal iguais à lista.
-- Versões antigas do app não conhecem a lista: quando elas mudam as horas ou a plataforma,
-- a mudança vai para a plataforma principal.
-- ---------------------------------------------------------------
create or replace function public.logs_platform_hours()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_lista jsonb := new.platform_hours;
  v_nova jsonb := '[]'::jsonb;
  v_item jsonb;
  v_horas integer;
  v_resto integer := 0;
  v_total integer;
  v_pos integer;
begin
  if v_lista is null then
    return new;
  end if;
  if jsonb_typeof(v_lista) <> 'array' or jsonb_array_length(v_lista) > 10 then
    raise exception 'plataformas_invalidas';
  end if;

  if tg_op = 'UPDATE' and v_lista is not distinct from old.platform_hours then
    if new.platform is distinct from old.platform or new.platform_id is distinct from old.platform_id then
      select x.ord - 1 into v_pos
        from jsonb_array_elements(v_lista) with ordinality as x(item, ord)
       where (x.item ->> 'id')::integer is not distinct from new.platform_id
         and (new.platform_id is not null or x.item ->> 'name' is not distinct from new.platform)
       limit 1;
      if v_pos is not null then
        -- Já está na lista: vira a principal
        v_lista := jsonb_build_array(v_lista -> v_pos) || (v_lista - v_pos);
      else
        v_lista := jsonb_set(v_lista, '{0}',
          (v_lista -> 0) || jsonb_build_object('id', new.platform_id, 'name', new.platform));
      end if;
    end if;
    if new.hours_played is null then
      select jsonb_agg(x.item || '{"hours": null}'::jsonb order by x.ord) into v_lista
        from jsonb_array_elements(v_lista) with ordinality as x(item, ord);
    else
      -- Aumento vai todo para a principal; o que não couber numa redução passa para as seguintes
      v_resto := new.hours_played - coalesce(old.hours_played, 0);
    end if;
  end if;

  for v_item in select x.item from jsonb_array_elements(v_lista) with ordinality as x(item, ord) order by x.ord loop
    v_horas := (v_item ->> 'hours')::integer;
    if v_resto <> 0 then
      v_horas := coalesce(v_horas, 0) + v_resto;
      v_resto := least(v_horas, 0);
      v_horas := greatest(v_horas, 0);
    end if;
    if v_horas < 0 or char_length(v_item ->> 'name') > 30 then
      raise exception 'plataformas_invalidas';
    end if;
    if v_horas is not null then
      v_total := coalesce(v_total, 0) + v_horas;
    end if;
    v_nova := v_nova || jsonb_build_array(
      jsonb_build_object('id', (v_item ->> 'id')::integer, 'name', v_item ->> 'name', 'hours', v_horas));
  end loop;

  new.hours_played := v_total;
  new.platform := v_nova -> 0 ->> 'name';
  new.platform_id := (v_nova -> 0 ->> 'id')::integer;
  new.platform_hours := case when jsonb_array_length(v_nova) > 1 then v_nova end;
  return new;
end;
$$;
revoke all on function public.logs_platform_hours() from public, anon, authenticated;

drop trigger if exists logs_platform_hours on public.logs;
create trigger logs_platform_hours before insert or update on public.logs
  for each row execute function public.logs_platform_hours();

-- ---------------------------------------------------------------
-- Feed: a atividade mostra todas as plataformas ("Switch 2 + Xbox Series").
-- Mesma função do 016, com essa mudança.
-- ---------------------------------------------------------------
create or replace function public.logs_after_save()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_status_mudou boolean := tg_op = 'INSERT' or new.status is distinct from old.status;
  v_review_nova boolean := new.review is not null and (tg_op = 'INSERT' or old.review is null);
  v_nota_mudou boolean := new.rating is not null and (tg_op = 'INSERT' or new.rating is distinct from old.rating);
  v_tipo text;
  v_ultimo bigint;
  v_plataforma text := coalesce(
    (select string_agg(x.item ->> 'name', ' + ' order by x.ord)
       from jsonb_array_elements(new.platform_hours) with ordinality as x(item, ord)),
    new.platform);
begin
  -- Mudou a visibilidade: o histórico daquele jogo acompanha
  if tg_op = 'UPDATE' and new.visibility is distinct from old.visibility then
    update public.events set visibility = new.visibility
     where user_id = new.user_id and game_id = new.game_id;
  end if;

  if not (v_status_mudou or v_review_nova or v_nota_mudou) then
    return null;
  end if;

  v_tipo := case
    when v_status_mudou then case new.status
      when 'wishlist' then 'wishlisted'
      when 'playing' then 'started'
      when 'finished' then 'finished'
      when 'dropped' then 'dropped'
    end
    when v_review_nova then 'reviewed'
    else 'rated'
  end;

  -- Atividade recente do mesmo jogo, ainda sem reações nem comentários: junta nela
  select e.id into v_ultimo
    from public.events e
   where e.user_id = new.user_id and e.game_id = new.game_id
     and e.created_at > now() - interval '10 minutes'
     and e.type <> 'week'
     and not exists (select 1 from public.event_reactions r where r.event_id = e.id)
     and not exists (select 1 from public.event_comments c where c.event_id = e.id)
   order by e.id desc
   limit 1;

  if v_ultimo is not null then
    update public.events set
      type = case
        when v_status_mudou then v_tipo
        when v_tipo = 'reviewed' and type = 'rated' then 'reviewed'
        else type
      end,
      platform = v_plataforma,
      rating = new.rating,
      with_review = with_review or v_review_nova,
      visibility = new.visibility
     where id = v_ultimo;
  else
    insert into public.events (user_id, game_id, type, platform, rating, visibility, with_review)
    values (new.user_id, new.game_id, v_tipo, v_plataforma, new.rating, new.visibility, v_review_nova);
  end if;

  return null;
end;
$$;

-- ---------------------------------------------------------------
-- "Gerar arquivo": mesma função do 024, com as horas por plataforma
-- ---------------------------------------------------------------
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
                    'horas', l.hours_played, 'horas_por_plataforma', l.platform_hours, 'review', l.review, 'spoiler', l.has_spoilers, 'visibilidade', l.visibility,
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
    'marcacoes', coalesce((select jsonb_agg(jsonb_build_object('jogo', g.name, 'quem_marcou', a.username, 'pessoa_marcada', b.username,
                    'situacao', t.status, 'em', t.created_at) order by t.created_at desc)
                  from public.play_tags t
                  join public.games g on g.igdb_id = t.game_id
                  join public.profiles a on a.id = t.tagger
                  join public.profiles b on b.id = t.tagged
                 where (t.tagger = auth.uid() and t.status <> 'declined') or t.tagged = auth.uid()), '[]'::jsonb),
    'preferencias_de_avisos', (select to_jsonb(n) - 'user_id' from public.notification_prefs n where n.user_id = auth.uid())
  )
  where auth.uid() is not null;
$$;

revoke all on function public.export_my_data() from public, anon;
grant execute on function public.export_my_data() to authenticated;

-- ---------------------------------------------------------------
-- Conferência: usa uma tabela temporária, criada e apagada aqui dentro. Não toca em nenhum registro.
-- O comando é montado com format() porque o SQL Editor, ao ver uma tabela nova no texto, tenta ligar o RLS
-- nela depois de rodar, e a essa altura ela já não existe.
-- ---------------------------------------------------------------
do $$
declare
  r record;
begin
  execute format('create temp %s conferir_horas (like public.logs including defaults including constraints)', 'table');
  execute 'create trigger conferir before insert or update on conferir_horas
             for each row execute function public.logs_platform_hours()';

  insert into conferir_horas (user_id, game_id, status, platform_hours)
  values ('00000000-0000-0000-0000-000000000000', 1, 'playing',
          '[{"id":508,"name":"Switch 2","hours":7},{"id":169,"name":"Xbox Series","hours":3}]') returning * into r;
  if r.hours_played <> 10 or r.platform <> 'Switch 2' or r.platform_id <> 508 then raise exception 'conferencia 1: %', r; end if;

  -- App antigo soma 2 horas: vão para a principal
  update conferir_horas set hours_played = 12 returning * into r;
  if r.hours_played <> 12 or r.platform_hours -> 0 ->> 'hours' <> '9' then raise exception 'conferencia 2: %', r; end if;

  -- App antigo baixa para 2: tira da principal e depois da outra
  update conferir_horas set hours_played = 2 returning * into r;
  if r.hours_played <> 2 or r.platform_hours -> 0 ->> 'hours' <> '0' or r.platform_hours -> 1 ->> 'hours' <> '2' then raise exception 'conferencia 3: %', r; end if;

  -- App antigo escolhe a outra plataforma: ela vira a principal
  update conferir_horas set platform = 'Xbox Series', platform_id = 169 returning * into r;
  if r.hours_played <> 2 or r.platform <> 'Xbox Series' or jsonb_array_length(r.platform_hours) <> 2
     or r.platform_hours -> 1 ->> 'name' <> 'Switch 2' then raise exception 'conferencia 4: %', r; end if;

  -- Mudar só o status não mexe em nada
  update conferir_horas set status = 'finished' returning * into r;
  if r.hours_played <> 2 or r.platform <> 'Xbox Series' then raise exception 'conferencia 5: %', r; end if;

  -- App antigo apaga as horas: as plataformas continuam
  update conferir_horas set hours_played = null returning * into r;
  if r.hours_played is not null or jsonb_array_length(r.platform_hours) <> 2 then raise exception 'conferencia 6: %', r; end if;

  -- Volta a uma plataforma só
  update conferir_horas set platform_hours = null, platform = 'PC', platform_id = 6, hours_played = 5 returning * into r;
  if r.hours_played <> 5 or r.platform <> 'PC' or r.platform_hours is not null then raise exception 'conferencia 7: %', r; end if;

  execute format('drop %s conferir_horas', 'table');
end;
$$;

notify pgrst, 'reload schema';
