-- Quicksave App · 021_idioma.sql
-- Versão 0.4.0: idioma das notificações (push), guardado por celular.
-- O app manda o idioma a cada abertura. Quem ainda não atualizou continua recebendo em português.
-- Rodar no SQL Editor do projeto Supabase DO APP, depois do 020. Pode rodar de novo sem problema.

alter table public.push_tokens add column if not exists language text not null default 'pt';
alter table public.push_tokens drop constraint if exists push_tokens_language_check;
alter table public.push_tokens add constraint push_tokens_language_check check (language in ('pt', 'en'));

-- Só muda o celular da própria pessoa
create or replace function public.set_push_language(p_token text, p_language text)
returns void
language sql security definer set search_path = '' as $$
  update public.push_tokens
     set language = case when p_language = 'en' then 'en' else 'pt' end, updated_at = now()
   where token = p_token and user_id = auth.uid();
$$;

revoke all on function public.set_push_language(text, text) from public, anon;
grant execute on function public.set_push_language(text, text) to authenticated;

notify pgrst, 'reload schema';
