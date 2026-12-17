-- ============================================================================
-- The invitation to the members' WhatsApp group, in both welcome emails: the
-- one for joining with a package, and the one for registering only. Both are
-- sent only once the registration fee is confirmed.
--
-- The wording and the link can be changed in Admin → Emails afterwards. An
-- email that already has a WhatsApp group link is left as it is, so running
-- this again changes nothing.
-- ============================================================================

-- After the sign-in details. If that paragraph has been reworded, at the end.
update public.email_templates
set body = case
  when position(E'\n\nWe will email you a few days before' in body) > 0 then
    replace(
      body,
      E'\n\nWe will email you a few days before',
      E'\n\n**Join our WhatsApp group.** It is for registered members only, and it is where we share news and updates.\n\n[[Join the WhatsApp group|https://chat.whatsapp.com/GrKgGBRuNT7FVJoPedXZPp?s=sw&p=i&iam=2]]\n\nWe will email you a few days before'
    )
  else
    body || E'\n\n**Join our WhatsApp group.** It is for registered members only, and it is where we share news and updates.\n\n[[Join the WhatsApp group|https://chat.whatsapp.com/GrKgGBRuNT7FVJoPedXZPp?s=sw&p=i&iam=2]]'
  end
where key = 'welcome' and body not like '%chat.whatsapp.com/%';

-- Before the receipt link, which stays last.
update public.email_templates
set body = case
  when position(E'\n\nYour receipt: ' in body) > 0 then
    replace(
      body,
      E'\n\nYour receipt: ',
      E'\n\n**Join our WhatsApp group.** It is for registered members only, and it is where we share news and updates.\n\n[[Join the WhatsApp group|https://chat.whatsapp.com/GrKgGBRuNT7FVJoPedXZPp?s=sw&p=i&iam=2]]\n\nYour receipt: '
    )
  else
    body || E'\n\n**Join our WhatsApp group.** It is for registered members only, and it is where we share news and updates.\n\n[[Join the WhatsApp group|https://chat.whatsapp.com/GrKgGBRuNT7FVJoPedXZPp?s=sw&p=i&iam=2]]'
  end
where key = 'member_welcome' and body not like '%chat.whatsapp.com/%';
