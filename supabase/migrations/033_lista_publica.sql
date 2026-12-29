-- Quicksave App · 033_lista_publica.sql
-- Página pública da lista no site (quicksavegames.com.br/lista/...), aberta sem login.
-- Só entrega listas de "Todos" que não estejam escondidas, de contas adultas e não suspensas.
-- Só o servidor do site consegue chamar (chave secreta, papel service_role).
-- Rodar no SQL Editor do projeto Supabase DO APP, depois do 032. Pode rodar de novo sem problema.

create or replace function public.public_list(p_id uuid)
returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
           'id', x.id, 'name', x.name, 'description', x.description, 'numbered', x.numbered,
           'username', p.username, 'updated_at', x.updated_at,
           'likes', (select count(*) from public.list_likes k where k.list_id = x.id),
           'items', private.list_covers(x.id, 100))
    from public.lists x
    join public.profiles p on p.id = x.user_id
   where x.id = p_id
     and x.visibility = 'public'
     and x.hidden_at is null
     and p.username is not null
     and p.suspended_at is null
     and not public.is_minor(x.user_id);
$$;

revoke all on function public.public_list(uuid) from public, anon, authenticated;
grant execute on function public.public_list(uuid) to service_role;

-- ---------------------------------------------------------------
-- Conferência: só lê, não grava nada
-- ---------------------------------------------------------------
do $$
begin
  if exists (select 1 from public.lists x
              where (x.visibility <> 'public' or x.hidden_at is not null) and public.public_list(x.id) is not null) then
    raise exception 'conferencia: uma lista fechada ficou visível';
  end if;
  if has_function_privilege('anon', 'public.public_list(uuid)', 'execute')
     or has_function_privilege('authenticated', 'public.public_list(uuid)', 'execute') then
    raise exception 'conferencia: a função ficou aberta para o app';
  end if;
end;
$$;

notify pgrst, 'reload schema';
