-- Live Support: the AI replies were invisible to guests.
--
-- The live-support-chat Edge Function saves its replies with the
-- service role and never sets guest_token. The anon SELECT policy
-- on ai_chat_messages is "guest_token IS NOT NULL", so a guest
-- could read their own messages and the client-saved fallback
-- rows (both carry the token) but NEVER the bot's real answers —
-- the chat looked like it only ever said "temporarily
-- unavailable", and client retries piled up duplicate replies.
--
-- Fix: a BEFORE INSERT trigger copies the conversation's
-- guest_token onto any message row that lacks one, and a backfill
-- repairs the rows the function already saved.

create or replace function private.fill_ai_message_guest_token()
returns trigger
language plpgsql
security definer
set search_path = public, private
as $$
begin
  if new.guest_token is null and new.conversation_id is not null then
    select c.guest_token into new.guest_token
    from public.ai_chat_conversations c
    where c.id = new.conversation_id;
  end if;
  return new;
end;
$$;

drop trigger if exists trg_fill_ai_message_guest_token on public.ai_chat_messages;
create trigger trg_fill_ai_message_guest_token
  before insert on public.ai_chat_messages
  for each row execute function private.fill_ai_message_guest_token();

update public.ai_chat_messages m
set guest_token = c.guest_token
from public.ai_chat_conversations c
where m.conversation_id = c.id
  and m.guest_token is null
  and c.guest_token is not null;
