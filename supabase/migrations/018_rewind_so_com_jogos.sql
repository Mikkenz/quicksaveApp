-- Quicksave App · 018_rewind_so_com_jogos.sql
-- O Rewind só existe (e só avisa) para quem teve pelo menos um jogo ou uma hora no período.
-- Ex.: quem só registrou jogos zerados em outros anos não ganha um Rewind vazio.
-- Rodar no SQL Editor do projeto Supabase DO APP, depois do 017. Pode rodar de novo sem problema.

-- Rewind "tem conteúdo"?
create or replace function private.rewind_tem_jogos(p_data jsonb)
returns boolean
language sql immutable set search_path = '' as $$
  select coalesce((p_data ->> 'jogos')::integer, 0) > 0 or coalesce((p_data ->> 'horas')::integer, 0) > 0;
$$;

-- Gera (ou atualiza) o Rewind de quem teve atividade no período; os vazios ficam de fora
create or replace function private.rewind_generate(p_period text)
returns integer
language plpgsql security definer set search_path = '' as $$
declare
  v_p public.rewind_periods%rowtype;
  v_total integer;
begin
  select * into v_p from public.rewind_periods where id = p_period;
  if not found then raise exception 'periodo_nao_encontrado'; end if;

  insert into public.rewinds (period_id, user_id, data)
  select v_p.id, x.user_id, x.data
    from (
      select u.user_id, private.rewind_compute(u.user_id, v_p.starts_on, v_p.ends_on, v_p.kind) as data
        from (
          select distinct e.user_id
            from public.events e
            join public.profiles pr on pr.id = e.user_id and pr.username is not null
           where e.type <> 'wishlisted'
             and e.created_at >= (v_p.starts_on::timestamp at time zone 'America/Sao_Paulo')
             and e.created_at < ((v_p.ends_on + 1)::timestamp at time zone 'America/Sao_Paulo')
        ) u
    ) x
   where private.rewind_tem_jogos(x.data)
  on conflict (period_id, user_id) do update set data = excluded.data, created_at = now();
  get diagnostics v_total = row_count;

  -- Gerado de novo com as contas novas: quem ficou sem jogos sai
  delete from public.rewinds r where r.period_id = p_period and not private.rewind_tem_jogos(r.data);

  update public.rewind_periods set generated_at = now() where id = p_period;
  return v_total;
end;
$$;

revoke all on function private.rewind_tem_jogos(jsonb) from public, anon, authenticated;
revoke all on function private.rewind_generate(text) from public, anon, authenticated;

-- Rewinds vazios que já existem (de antes desta regra) saem
delete from public.rewinds r where not private.rewind_tem_jogos(r.data);

-- Seus Rewinds publicados (o admin também vê os rascunhos), só os que têm jogos
create or replace function public.my_rewinds()
returns table (id text, kind text, title text, starts_on date, ends_on date, status text, seen boolean, published_at timestamptz)
language sql stable security definer set search_path = '' as $$
  select p.id, p.kind, p.title, p.starts_on, p.ends_on, p.status, r.seen_at is not null, p.published_at
    from public.rewinds r
    join public.rewind_periods p on p.id = r.period_id
   where r.user_id = auth.uid()
     and (p.status = 'published' or public.is_admin())
     and private.rewind_tem_jogos(r.data)
   order by p.ends_on desc, p.kind desc;
$$;

notify pgrst, 'reload schema';
