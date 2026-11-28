-- Quicksave App · 012_plataformas_cadastro.sql
-- Versão 0.2.0, etapa 3: plataformas escolhidas já no cadastro.
-- Rodar no SQL Editor do projeto Supabase DO APP, depois do 011. Pode rodar de novo sem problema.

-- A lista de plataformas aparece na tela de criar conta, antes do login.
-- É só a lista pública do IGDB, sem nada de ninguém.
grant select on public.platforms to anon;
drop policy if exists "plataformas para visitantes" on public.platforms;
create policy "plataformas para visitantes" on public.platforms for select to anon using (true);

-- Cadastro por e-mail: além do que já guardava, copia as plataformas dos metadados.
-- Só entram ids que existem na tabela platforms, no máximo 30. Se algo vier errado, fica vazio.
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  meta jsonb := coalesce(new.raw_user_meta_data, '{}'::jsonb);
  v_username text := nullif(lower(trim(meta ->> 'username')), '');
  v_birth date;
  v_terms text := left(nullif(trim(meta ->> 'terms_version'), ''), 20);
  v_platforms integer[] := '{}';
begin
  if v_username is not null and (
    v_username !~ '^[a-z0-9_]{3,20}$'
    or exists (select 1 from public.profiles p where p.username = v_username)
  ) then
    v_username := null;
  end if;

  begin
    v_birth := (meta ->> 'birth_date')::date;
    if v_birth < date '1900-01-01' or v_birth > current_date then
      v_birth := null;
    end if;
  exception when others then
    v_birth := null;
  end;

  begin
    if jsonb_typeof(meta -> 'platforms') = 'array' then
      select coalesce(array_agg(x.id), '{}')
        into v_platforms
        from (
          select distinct (e.valor)::integer as id
            from jsonb_array_elements_text(meta -> 'platforms') as e(valor)
           where e.valor ~ '^[0-9]{1,9}$'
        ) x
       where exists (select 1 from public.platforms p where p.igdb_id = x.id);
      v_platforms := v_platforms[1:30];
    end if;
  exception when others then
    v_platforms := '{}';
  end;

  insert into public.profiles (id, username, display_name, avatar_url, platforms)
  values (
    new.id,
    v_username,
    left(coalesce(meta ->> 'display_name', meta ->> 'full_name', meta ->> 'name'), 50),
    left(coalesce(meta ->> 'avatar_url', meta ->> 'picture'), 500),
    coalesce(v_platforms, '{}')
  );

  insert into public.profile_private (id, birth_date, guardian_email, terms_version, terms_accepted_at)
  values (
    new.id,
    v_birth,
    left(nullif(trim(meta ->> 'guardian_email'), ''), 254),
    v_terms,
    case when v_terms is not null then now() end
  );

  return new;
end;
$$;

revoke all on function public.handle_new_user() from public, anon, authenticated;

notify pgrst, 'reload schema';
