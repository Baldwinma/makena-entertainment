-- Afro Nation (référencement) : met à jour les pages Portimão déjà publiées dans Admin.
-- À lancer une fois dans Supabase (SQL Editor). Ne crée ni ne modifie aucune table : seulement des lignes existantes
-- de app_settings (site:page:en:…). Peut être relancé sans risque.
-- - Guides, FAQ et page Portimão : titre et description Google (seo_titre, seo_description) toujours écrits.
-- - Soirées : noms inchangés ; titre Google « nom · Afro Nation Festival Week … » (kick-off : nom seul), seulement si jamais modifié dans Admin ; description Google écrite.
-- - Textes visibles (accroche, intro, texte) : remplacés seulement s'ils n'ont pas été modifiés dans Admin.
-- - FAQ : la question « Is this the official Afro Nation after party? » ajoutée une seule fois.
-- Les pages jamais publiées dans Admin prennent déjà le contenu du dépôt : aucune ligne n'est touchée pour elles.

update app_settings set value = (jsonb_set(jsonb_set(value::jsonb, '{seo_titre}', to_jsonb('Afro Nation Week Portimão 2027: After Parties | Makena'::text)), '{seo_description}', to_jsonb('13 Makena day and night parties during Afro Nation week in Portimão, Algarve, June 5 to 13, 2027: after parties, pool and day parties. 18+.'::text)))::text, updated_at = now()
  where key = 'site:page:en:portimao';
update app_settings set value = (jsonb_set(value::jsonb, '{accroche}', to_jsonb('The most iconic parties of Afro Nation week: 13 day and night parties in Portimão, Algarve.'::text)))::text, updated_at = now()
  where key = 'site:page:en:portimao' and value::jsonb ->> 'accroche' = 'The most iconic parties of festival week: 13 day and night parties in Portimão, Algarve.';
update app_settings set value = (jsonb_set(jsonb_set(value::jsonb, '{seo_titre}', to_jsonb('Afro Nation After Parties Portimão 2027 | Makena'::text)), '{seo_description}', to_jsonb('Nine Makena after parties during Afro Nation week in Portimão, June 5 to 13, 2027. 10 PM to 4 AM, 18+, tickets for every night.'::text)))::text, updated_at = now()
  where key = 'site:page:en:afronation-after-parties-portimao';
update app_settings set value = (jsonb_set(value::jsonb, '{intro}', to_jsonb('Nine Makena night parties during Afro Nation week 2027 in Portimão, one every night from June 5 to 13. Doors open at 10 PM and the music runs till 4 AM. Tickets for every night are on sale below.'::text)))::text, updated_at = now()
  where key = 'site:page:en:afronation-after-parties-portimao' and value::jsonb ->> 'intro' = 'Nine Makena night parties during festival week 2027 in Portimão, one every night from June 5 to 13. Doors open at 10 PM and the music runs till 4 AM. Tickets for every night are on sale below.';
update app_settings set value = (jsonb_set(jsonb_set(value::jsonb, '{seo_titre}', to_jsonb('Best Afro Nation After Party in Portimão 2027 | Makena'::text)), '{seo_description}', to_jsonb('The best after party in Portimão during Afro Nation week: Makena''s picks for June 5 to 13, 2027. All White Night, Caribbean night, Welcome Party. 18+.'::text)))::text, updated_at = now()
  where key = 'site:page:en:afronation-after-party-portimao';
update app_settings set value = (jsonb_set(value::jsonb, '{intro}', to_jsonb('Only one free night during Afro Nation week 2027? These are the Makena nights we would pick, based on what sold out first in 2026. Every night party is on sale below, 10 PM to 4 AM, June 5 to 13 in Portimão.'::text)))::text, updated_at = now()
  where key = 'site:page:en:afronation-after-party-portimao' and value::jsonb ->> 'intro' = 'Only one free night during festival week 2027? These are the Makena nights we would pick, based on what sold out first in 2026. Every night party is on sale below, 10 PM to 4 AM, June 5 to 13 in Portimão.';
update app_settings set value = (jsonb_set(jsonb_set(value::jsonb, '{seo_titre}', to_jsonb('Afro Nation Week Portimão 2027 FAQ | Makena'::text)), '{seo_description}', to_jsonb('Afro Nation week 2027 in Portimão: 13 Makena parties June 5–13, ticket releases from €15, entry, dress codes and refunds.'::text)))::text, updated_at = now()
  where key = 'site:page:en:afronation-portimao-faq';
update app_settings set value = (jsonb_set(value::jsonb, '{intro}', to_jsonb('Everything about Makena''s {nombre} parties in Portimão during Afro Nation week 2027: ticket releases, prices, entry and refunds.'::text)))::text, updated_at = now()
  where key = 'site:page:en:afronation-portimao-faq' and value::jsonb ->> 'intro' = 'Everything about Makena''s festival week 2027 in Portimão: the {nombre} parties, ticket releases, prices, entry and refunds.';
update app_settings set value = (jsonb_set(jsonb_set(value::jsonb, '{seo_titre}', to_jsonb('Pool Parties Portimão 2027, Afro Nation Week | Makena'::text)), '{seo_description}', to_jsonb('Pool and day parties in Portimão during Afro Nation week, June 5 to 13, 2027. Brunch, R&B, All White Day, 12 PM to 8 PM. Tickets on sale.'::text)))::text, updated_at = now()
  where key = 'site:page:en:pool-parties-portimao';
update app_settings set value = (jsonb_set(value::jsonb, '{intro}', to_jsonb('Four Makena day parties during Afro Nation week 2027 in Portimão, from noon to 8 PM. Brunch, R&B and an all white afternoon under the Algarve sun, with tickets on sale below.'::text)))::text, updated_at = now()
  where key = 'site:page:en:pool-parties-portimao' and value::jsonb ->> 'intro' = 'Four Makena day parties during festival week 2027 in Portimão, from noon to 8 PM. Brunch, R&B and an all white afternoon under the Algarve sun, with tickets on sale below.';
update app_settings set value = (jsonb_set(jsonb_set(value::jsonb, '{seo_titre}', to_jsonb('Boat Parties Portimão 2027, Afro Nation Week | Makena'::text)), '{seo_description}', to_jsonb('The Makena Boat Party in Portimão during Afro Nation week: four hours on the water in 2026. See what is on sale for June 5 to 13, 2027.'::text)))::text, updated_at = now()
  where key = 'site:page:en:boat-parties-portimao';
update app_settings set value = (jsonb_set(value::jsonb, '{intro}', to_jsonb('The Makena Boat Party took four hours on the water off Portimão during Afro Nation week 2026. It is not on the 2027 programme yet, so here is what is already on sale for June 5 to 13, 2027, and what the boat looked like last year.'::text)))::text, updated_at = now()
  where key = 'site:page:en:boat-parties-portimao' and value::jsonb ->> 'intro' = 'The Makena Boat Party took four hours on the water off Portimão during festival week 2026. It is not on the 2027 programme yet, so here is what is already on sale for June 5 to 13, 2027, and what the boat looked like last year.';
update app_settings set value = (jsonb_insert(value::jsonb, '{faq,1}', '{"q":"Is this the official Afro Nation after party?","r":"No. Makena is an independent organiser, not affiliated with Afro Nation. Our parties take place in Portimão during the same week, and a festival ticket does not give entry to Makena parties."}'::jsonb))::text, updated_at = now()
  where key = 'site:page:en:afronation-portimao-faq' and jsonb_typeof(value::jsonb -> 'faq') = 'array'
  and not (value::jsonb -> 'faq') @> '[{"q":"Is this the official Afro Nation after party?"}]'::jsonb;
update app_settings set value = (jsonb_set(value::jsonb, '{seo_description}', to_jsonb('All White Day: a Makena day party in Portimão during Afro Nation week. June 8, 2027, 12 PM to 8 PM. 18+.'::text)))::text, updated_at = now()
  where key = 'site:page:en:portimao-2027-all-white-day';
update app_settings set value = (jsonb_set(value::jsonb, '{texte}', to_jsonb('June 8th is all white, from noon to night. The All White Day runs from 12 PM to 8 PM in Portimão: sun, music and cocktails, with everyone dressed to impress in white.

All White Day is one of the Makena day and night parties in Portimão during Afro Nation week 2027, from June 5 to 13.

It''s the day half your camera roll will come from. White outfits under the Algarve sun photograph beautifully, and everyone around you made the same effort.

The dress code is the point. Linen, cotton, silk, sneakers or heels: it all works as long as it''s white, and the room looks better for it.

Then go back, freshen up and return for the All White Night at 10 PM. Same dress code, a different energy, and the best way to spend the whole of June 8th.

Each release costs more than the last, so book early and pay less. Plan the outfit now and you''ll be ready on the day.'::text)))::text, updated_at = now()
  where key = 'site:page:en:portimao-2027-all-white-day' and value::jsonb ->> 'texte' = 'June 8th is all white, from noon to night. The All White Day runs from 12 PM to 8 PM in Portimão: sun, music and cocktails, with everyone dressed to impress in white.

It''s the day half your camera roll will come from. White outfits under the Algarve sun photograph beautifully, and everyone around you made the same effort.

The dress code is the point. Linen, cotton, silk, sneakers or heels: it all works as long as it''s white, and the room looks better for it.

Then go back, freshen up and return for the All White Night at 10 PM. Same dress code, a different energy, and the best way to spend the whole of June 8th.

Each release costs more than the last, so book early and pay less. Plan the outfit now and you''ll be ready on the day.';
update app_settings set value = (jsonb_set(value::jsonb, '{seo_description}', to_jsonb('All White Night: a Makena night party in Portimão during Afro Nation week. June 8, 2027, 10 PM to 4 AM. 18+.'::text)))::text, updated_at = now()
  where key = 'site:page:en:portimao-2027-all-white-night';
update app_settings set value = (jsonb_set(value::jsonb, '{texte}', to_jsonb('Pure white, pure elegance, no second chances. After the All White Day, the night takes over on June 8th from 10 PM till 4 AM.

All White Night is one of the Makena day and night parties in Portimão during Afro Nation week 2027, from June 5 to 13.

This is one of the most iconic nights of the week. The dress code is all white and the room shows it: everyone made the effort, on the dancefloor and in every photo.

White under the lights looks different from white in the sun. The day was relaxed. The night is elegant, a little more dressed up, and it gets louder as it goes.

If you did the day party, you already know half the room. If you skipped it, this is where you catch up, and it''s the night everyone remembers when they show their photos.

Plan the outfit now and book the ticket with it. Prices rise with each release, and a night like this doesn''t wait for anyone.'::text)))::text, updated_at = now()
  where key = 'site:page:en:portimao-2027-all-white-night' and value::jsonb ->> 'texte' = 'Pure white, pure elegance, no second chances. After the All White Day, the night takes over on June 8th from 10 PM till 4 AM.

This is one of the most iconic nights of the week. The dress code is all white and the room shows it: everyone made the effort, on the dancefloor and in every photo.

White under the lights looks different from white in the sun. The day was relaxed. The night is elegant, a little more dressed up, and it gets louder as it goes.

If you did the day party, you already know half the room. If you skipped it, this is where you catch up, and it''s the night everyone remembers when they show their photos.

Plan the outfit now and book the ticket with it. Prices rise with each release, and a night like this doesn''t wait for anyone.';
update app_settings set value = (jsonb_set(value::jsonb, '{seo_description}', to_jsonb('Amapiano vs Afrobeat Night: a Makena night party in Portimão during Afro Nation week. June 9, 2027, 10 PM to 4 AM. 18+.'::text)))::text, updated_at = now()
  where key = 'site:page:en:portimao-2027-amapiano-vs-afrobeat';
update app_settings set value = (jsonb_set(value::jsonb, '{texte}', to_jsonb('Amapiano on one side, Afrobeats on the other, back to back all night. On June 9th from 10 PM till 4 AM, Makena runs the sound clash of the week.

Amapiano vs Afrobeat Night is one of the Makena day and night parties in Portimão during Afro Nation week 2027, from June 5 to 13.

This night is about Africa in motion: its history, how its sound evolved and the energy it still brings to a dancefloor.

Both sides go at it all night. One track pulls the room toward the log drum, the next one brings it straight back to Afrobeats, and the crowd decides who takes the night.

Come with your team and argue about it on the dancefloor. Nobody leaves this one agreeing, and nobody leaves early either.

So, which side are you on? Pick it before the price moves: each release costs more than the one before.'::text)))::text, updated_at = now()
  where key = 'site:page:en:portimao-2027-amapiano-vs-afrobeat' and value::jsonb ->> 'texte' = 'Amapiano on one side, Afrobeats on the other, back to back all night. On June 9th from 10 PM till 4 AM, Makena runs the sound clash of the week.

This night is about Africa in motion: its history, how its sound evolved and the energy it still brings to a dancefloor.

Both sides go at it all night. One track pulls the room toward the log drum, the next one brings it straight back to Afrobeats, and the crowd decides who takes the night.

Come with your team and argue about it on the dancefloor. Nobody leaves this one agreeing, and nobody leaves early either.

So, which side are you on? Pick it before the price moves: each release costs more than the one before.';
update app_settings set value = (jsonb_set(value::jsonb, '{seo_description}', to_jsonb('Brunch & Day Party: a Makena day party in Portimão during Afro Nation week. June 13, 2027, 12 PM to 8 PM. 18+.'::text)))::text, updated_at = now()
  where key = 'site:page:en:portimao-2027-brunch-day-party-june-13';
update app_settings set value = (jsonb_set(value::jsonb, '{texte}', to_jsonb('The last day party of the week. Brunch, cocktails and music from 12 PM to 8 PM on June 13th: one more afternoon in Portimão''s sun before it''s over.

Brunch & Day Party is one of the Makena day and night parties in Portimão during Afro Nation week 2027, from June 5 to 13.

By now you know half the crowd. It''s where the stories of the week get retold, with the people who were there for all of them.

Take it slow at the start. Eat, catch up and order one more cocktail, because the music picks up through the afternoon and the last day party of the week deserves a proper finish.

The Closing Night follows at 10 PM. Go from one to the other and June 13th becomes the longest and best day of the whole run.

Prices rise with each release, so don''t leave it to the last day.'::text)))::text, updated_at = now()
  where key = 'site:page:en:portimao-2027-brunch-day-party-june-13' and value::jsonb ->> 'texte' = 'The last day party of the week. Brunch, cocktails and music from 12 PM to 8 PM on June 13th: one more afternoon in Portimão''s sun before it''s over.

By now you know half the crowd. It''s where the stories of the week get retold, with the people who were there for all of them.

Take it slow at the start. Eat, catch up and order one more cocktail, because the music picks up through the afternoon and the last day party of the week deserves a proper finish.

The Closing Night follows at 10 PM. Go from one to the other and June 13th becomes the longest and best day of the whole run.

Prices rise with each release, so don''t leave it to the last day.';
update app_settings set value = (jsonb_set(value::jsonb, '{seo_description}', to_jsonb('Brunch & Day Party: a Makena day party in Portimão during Afro Nation week. June 6, 2027, 12 PM to 8 PM. 18+.'::text)))::text, updated_at = now()
  where key = 'site:page:en:portimao-2027-brunch-day-party-june-6';
update app_settings set value = (jsonb_set(value::jsonb, '{texte}', to_jsonb('Sunday in the Algarve starts slow and ends loud. On June 6th, the Brunch & Day Party runs from 12 PM to 8 PM: brunch, cold cocktails and music that climbs a little more every hour.

Brunch & Day Party is one of the Makena day and night parties in Portimão during Afro Nation week 2027, from June 5 to 13.

It''s the easiest way to find the Welcome Party crowd again. Same people, daylight this time, and better outfits.

Come hungry and stay for the afternoon. The plates go first, then the drinks, then the dancing, and somewhere around five o''clock nobody is sitting down anymore.

When it ends at 8 PM you have two hours to change. Sunday Funday picks up the same night at 10 PM, so the day never really stops.

Prices rise with each release, so the earlier you book, the less you pay.'::text)))::text, updated_at = now()
  where key = 'site:page:en:portimao-2027-brunch-day-party-june-6' and value::jsonb ->> 'texte' = 'Sunday in the Algarve starts slow and ends loud. On June 6th, the Brunch & Day Party runs from 12 PM to 8 PM: brunch, cold cocktails and music that climbs a little more every hour.

It''s the easiest way to find the Welcome Party crowd again. Same people, daylight this time, and better outfits.

Come hungry and stay for the afternoon. The plates go first, then the drinks, then the dancing, and somewhere around five o''clock nobody is sitting down anymore.

When it ends at 8 PM you have two hours to change. Sunday Funday picks up the same night at 10 PM, so the day never really stops.

Prices rise with each release, so the earlier you book, the less you pay.';
update app_settings set value = (jsonb_set(value::jsonb, '{seo_description}', to_jsonb('Makena Closing Night: a Makena night party in Portimão during Afro Nation week. June 13, 2027, 10 PM to 4 AM. 18+.'::text)))::text, updated_at = now()
  where key = 'site:page:en:portimao-2027-closing-night';
update app_settings set value = (jsonb_set(value::jsonb, '{texte}', to_jsonb('It''s going down. The last party of the Makena run in Portimão takes over June 13th, from 10 PM till 4 AM. Dress to kill, vibe to thrill.

Makena Closing Night is one of the Makena day and night parties in Portimão during Afro Nation week 2027, from June 5 to 13.

Everyone who came for the week ends up in this room, and nobody wants it to end. The energy is high, the crowd is ready, and the closing chapter starts here.

You''ll see the friends from the Welcome Party, the brunch table, the all white photos and the sound clash, all on one dancefloor one last time.

It''s the night you''ll talk about until the next edition. The last song, the last group photo and the promise to come back next year all happen here.

There''s no night after this one, and the price goes up with every release. Don''t hear about it the next morning.'::text)))::text, updated_at = now()
  where key = 'site:page:en:portimao-2027-closing-night' and value::jsonb ->> 'texte' = 'It''s going down. The last party of the Makena run in Portimão takes over June 13th, from 10 PM till 4 AM. Dress to kill, vibe to thrill.

Everyone who came for the week ends up in this room, and nobody wants it to end. The energy is high, the crowd is ready, and the closing chapter starts here.

You''ll see the friends from the Welcome Party, the brunch table, the all white photos and the sound clash, all on one dancefloor one last time.

It''s the night you''ll talk about until the next edition. The last song, the last group photo and the promise to come back next year all happen here.

There''s no night after this one, and the price goes up with every release. Don''t hear about it the next morning.';
update app_settings set value = (jsonb_set(value::jsonb, '{seo_description}', to_jsonb('Red Flag Party: a Makena night party in Portimão during Afro Nation week. June 11, 2027, 10 PM to 4 AM. 18+.'::text)))::text, updated_at = now()
  where key = 'site:page:en:portimao-2027-red-flag-party';
update app_settings set value = (jsonb_set(value::jsonb, '{texte}', to_jsonb('Flags up. On June 11th from 10 PM till 4 AM, we celebrate where we come from at the Red Flag Party.

Red Flag Party is one of the Makena day and night parties in Portimão during Afro Nation week 2027, from June 5 to 13.

Bring your flag, wear your colours and represent your heritage on the dancefloor. That''s the dress code.

Every flag in the room tells someone''s story, and at some point in the night they''re all in the air together. It''s the night of the week about pride and unity.

Come with the people who share your flag, and leave knowing people from a dozen others. The photos from this one always need a second look to count all the colours.

Find your flag now. Prices go up with every release, so book before the next one opens.'::text)))::text, updated_at = now()
  where key = 'site:page:en:portimao-2027-red-flag-party' and value::jsonb ->> 'texte' = 'Flags up. On June 11th from 10 PM till 4 AM, we celebrate where we come from at the Red Flag Party.

Bring your flag, wear your colours and represent your heritage on the dancefloor. That''s the dress code.

Every flag in the room tells someone''s story, and at some point in the night they''re all in the air together. It''s the night of the week about pride and unity.

Come with the people who share your flag, and leave knowing people from a dozen others. The photos from this one always need a second look to count all the colours.

Find your flag now. Prices go up with every release, so book before the next one opens.';
update app_settings set value = (jsonb_set(value::jsonb, '{seo_description}', to_jsonb('RnB Day Party: a Makena day party in Portimão during Afro Nation week. June 12, 2027, 12 PM to 8 PM. 18+.'::text)))::text, updated_at = now()
  where key = 'site:page:en:portimao-2027-rnb-day-party';
update app_settings set value = (jsonb_set(value::jsonb, '{texte}', to_jsonb('June 12th is R&B only. Smooth R&B, slow jams and the classics you forgot you loved, under the sun from 12 PM to 8 PM.

RnB Day Party is one of the Makena day and night parties in Portimão during Afro Nation week 2027, from June 5 to 13.

The crowd is limited, which keeps it easy: room to dance, people singing every word, and that afternoon feeling you can''t recreate twice.

It''s the softest day of the week, and that''s why people love it. A drink in hand, a song you haven''t heard in years, and everyone around you singing along.

Then stay for the night. Throwback 2000 Hits starts at 10 PM, so June 12th becomes a full day of songs you know by heart.

Book this one before the next release raises the price. With a limited crowd, it won''t stay open long.'::text)))::text, updated_at = now()
  where key = 'site:page:en:portimao-2027-rnb-day-party' and value::jsonb ->> 'texte' = 'June 12th is R&B only. Smooth R&B, slow jams and the classics you forgot you loved, under the sun from 12 PM to 8 PM.

The crowd is limited, which keeps it easy: room to dance, people singing every word, and that afternoon feeling you can''t recreate twice.

It''s the softest day of the week, and that''s why people love it. A drink in hand, a song you haven''t heard in years, and everyone around you singing along.

Then stay for the night. Throwback 2000 Hits starts at 10 PM, so June 12th becomes a full day of songs you know by heart.

Book this one before the next release raises the price. With a limited crowd, it won''t stay open long.';
update app_settings set value = (jsonb_set(value::jsonb, '{seo_description}', to_jsonb('Soca · Dancehall · Kompa · Reggaeton Night: a Makena night party in Portimão during Afro Nation week. June 10, 2027, 10 PM to 4 AM. 18+.'::text)))::text, updated_at = now()
  where key = 'site:page:en:portimao-2027-soca-dancehall-kompa-reggaeton';
update app_settings set value = (jsonb_set(value::jsonb, '{texte}', to_jsonb('Midweek, the Caribbean takes over. On June 10th from 10 PM till 4 AM, it''s Soca, Dancehall, Kompa and Reggaeton: Caribbean energy, all night.

Soca · Dancehall · Kompa · Reggaeton Night is one of the Makena day and night parties in Portimão during Afro Nation week 2027, from June 5 to 13.

Four sounds, one room. The night moves from Soca to Dancehall, from Kompa to Reggaeton, and it never slows down long enough to sit.

The crowd is limited and the vibes are real. Pull up with your people, or come on your own and meet them here.

It lands right in the middle of the week, when everyone has found their rhythm and their friends. That''s why it feels like the loosest night of the run.

Tickets are sold in releases, and the price climbs with each one. With a limited crowd, the last release can go before you decide.'::text)))::text, updated_at = now()
  where key = 'site:page:en:portimao-2027-soca-dancehall-kompa-reggaeton' and value::jsonb ->> 'texte' = 'Midweek, the Caribbean takes over. On June 10th from 10 PM till 4 AM, it''s Soca, Dancehall, Kompa and Reggaeton: Caribbean energy, all night.

Four sounds, one room. The night moves from Soca to Dancehall, from Kompa to Reggaeton, and it never slows down long enough to sit.

The crowd is limited and the vibes are real. Pull up with your people, or come on your own and meet them here.

It lands right in the middle of the week, when everyone has found their rhythm and their friends. That''s why it feels like the loosest night of the run.

Tickets are sold in releases, and the price climbs with each one. With a limited crowd, the last release can go before you decide.';
update app_settings set value = (jsonb_set(value::jsonb, '{seo_description}', to_jsonb('Sunday Funday: a Makena night party in Portimão during Afro Nation week. June 6, 2027, 10 PM to 4 AM. 18+.'::text)))::text, updated_at = now()
  where key = 'site:page:en:portimao-2027-sunday-funday';
update app_settings set value = (jsonb_set(value::jsonb, '{texte}', to_jsonb('The brunch was the warm-up. On Sunday June 6th the weekend refuses to end: Sunday Funday runs from 10 PM till 4 AM, with global sounds and the crowd that came for the full week.

Sunday Funday is one of the Makena day and night parties in Portimão during Afro Nation week 2027, from June 5 to 13.

By the second night the nerves are gone. Everyone knows a few faces, the dancefloor fills early, and Monday can wait.

Sunday Funday is the night the week finds its rhythm. The people you met at the Welcome Party and the brunch are all in one room again, and the music keeps changing so you never stop moving.

Come straight from the day party or take a nap and arrive fresh. Either way, you''ll want to be there when the room fills up.

One date, one night, and the price goes up with every release. Book it now and you''re set for the whole Sunday.'::text)))::text, updated_at = now()
  where key = 'site:page:en:portimao-2027-sunday-funday' and value::jsonb ->> 'texte' = 'The brunch was the warm-up. On Sunday June 6th the weekend refuses to end: Sunday Funday runs from 10 PM till 4 AM, with global sounds and the crowd that came for the full week.

By the second night the nerves are gone. Everyone knows a few faces, the dancefloor fills early, and Monday can wait.

Sunday Funday is the night the week finds its rhythm. The people you met at the Welcome Party and the brunch are all in one room again, and the music keeps changing so you never stop moving.

Come straight from the day party or take a nap and arrive fresh. Either way, you''ll want to be there when the room fills up.

One date, one night, and the price goes up with every release. Book it now and you''re set for the whole Sunday.';
update app_settings set value = (jsonb_set(value::jsonb, '{seo_description}', to_jsonb('Throwback 2000 Hits: a Makena night party in Portimão during Afro Nation week. June 12, 2027, 10 PM to 4 AM. 18+.'::text)))::text, updated_at = now()
  where key = 'site:page:en:portimao-2027-throwback-2000-hits';
update app_settings set value = (jsonb_set(value::jsonb, '{texte}', to_jsonb('After the RnB Day Party, the night goes back in time. On June 12th from 10 PM till 4 AM, it''s 2000s hits only, played loud for the crowd that grew up on them.

Throwback 2000 Hits is one of the Makena day and night parties in Portimão during Afro Nation week 2027, from June 5 to 13.

You know every song and every word, and so does everyone around you. That''s why the choruses on this night get so loud.

Every track is one you had on repeat at some point. Some take you back to a summer, some to a school party, and all of them get the whole room singing.

Bring the friends you used to sing these with. If they can''t come, you''ll find new ones by the second chorus.

The price goes up with each release. Book now and the only thing left to plan is your voice for the next morning.'::text)))::text, updated_at = now()
  where key = 'site:page:en:portimao-2027-throwback-2000-hits' and value::jsonb ->> 'texte' = 'After the RnB Day Party, the night goes back in time. On June 12th from 10 PM till 4 AM, it''s 2000s hits only, played loud for the crowd that grew up on them.

You know every song and every word, and so does everyone around you. That''s why the choruses on this night get so loud.

Every track is one you had on repeat at some point. Some take you back to a summer, some to a school party, and all of them get the whole room singing.

Bring the friends you used to sing these with. If they can''t come, you''ll find new ones by the second chorus.

The price goes up with each release. Book now and the only thing left to plan is your voice for the next morning.';
update app_settings set value = (jsonb_set(value::jsonb, '{seo_description}', to_jsonb('Welcome Party: a Makena night party in Portimão during Afro Nation week. June 5, 2027, 10 PM to 4 AM. 18+.'::text)))::text, updated_at = now()
  where key = 'site:page:en:portimao-2027-welcome-party';
update app_settings set value = (jsonb_set(value::jsonb, '{texte}', to_jsonb('Every week has a first night, and this is the one people still talk about on the flight home. On Saturday June 5th, Makena opens Portimão 2027 with the Welcome Party, from 10 PM till 4 AM.

Welcome Party is one of the Makena day and night parties in Portimão during Afro Nation week 2027, from June 5 to 13.

Makena has sold out editions in the Dominican Republic, Paris and Portimão. This is where the 2027 run starts, and where the tone for the whole week gets set.

The music moves between Afrobeats, Amapiano and Caribbean sounds all night. The crowd is curated, and most of the people in the room came to Portimão for the same reason you did.

The friends you spend the rest of the week with, you usually meet right here. By the end of the night you have a group chat, plans for the brunch and a reason to come back the next evening.

Tickets are sold in releases, and each release costs more than the last. If you''re coming for the week, the price of this night only goes up from here, so lock it in now.'::text)))::text, updated_at = now()
  where key = 'site:page:en:portimao-2027-welcome-party' and value::jsonb ->> 'texte' = 'Every week has a first night, and this is the one people still talk about on the flight home. On Saturday June 5th, Makena opens Portimão 2027 with the official Welcome Party, from 10 PM till 4 AM.

Makena has sold out editions in the Dominican Republic, Paris and Portimão. This is where the 2027 run starts, and where the tone for the whole week gets set.

The music moves between Afrobeats, Amapiano and Caribbean sounds all night. The crowd is curated, and most of the people in the room came to Portimão for the same reason you did.

The friends you spend the rest of the week with, you usually meet right here. By the end of the night you have a group chat, plans for the brunch and a reason to come back the next evening.

Tickets are sold in releases, and each release costs more than the last. If you''re coming for the week, the price of this night only goes up from here, so lock it in now.';

-- Portimão, Quick answers : réponse « next edition », seulement si elle n'a pas été modifiée dans Admin.
update app_settings a set value = (jsonb_set(a.value::jsonb, array['faq', (x.i - 1)::text, 'r'], to_jsonb('June 5–13, 2027, in Portimão, during Afro Nation week. Tap Get notified to hear first when tickets open.'::text)))::text, updated_at = now()
  from (select s.key, e.i from app_settings s, jsonb_array_elements(s.value::jsonb -> 'faq') with ordinality e(el, i)
        where s.key = 'site:page:en:portimao' and jsonb_typeof(s.value::jsonb -> 'faq') = 'array' and e.el ->> 'r' = 'June 5–13, 2027, in Portimão, during festival week. Tap Get notified to hear first when tickets open.') x
  where a.key = x.key;


-- Soirées de Portimão (2026 et 2027) : nom inchangé ; titre Google « nom · Afro Nation Festival Week … » (kick-off : nom seul).
-- Seulement si le titre est encore un ancien titre du dépôt (jamais modifié dans Admin).
update app_settings set value = (jsonb_set(value::jsonb, '{seo_titre}', to_jsonb('All White Day · Afro Nation Festival Week Portimão 2027'::text)))::text, updated_at = now()
  where key = 'site:page:en:portimao-2027-all-white-day' and value::jsonb ->> 'seo_titre' in ('All White Day · Portimão 2027 | Makena', 'All White Day · Afro Nation Week Portimão 2027 | Makena', 'All White Day');
update app_settings set value = (jsonb_set(value::jsonb, '{seo_titre}', to_jsonb('All White Night · Afro Nation Festival Week Portimão 2027'::text)))::text, updated_at = now()
  where key = 'site:page:en:portimao-2027-all-white-night' and value::jsonb ->> 'seo_titre' in ('All White Night · Portimão 2027 | Makena', 'All White Night · Afro Nation Week Portimão 2027 | Makena', 'All White Night');
update app_settings set value = (jsonb_set(value::jsonb, '{seo_titre}', to_jsonb('Amapiano vs Afrobeat Night · Afro Nation Festival Week 2027'::text)))::text, updated_at = now()
  where key = 'site:page:en:portimao-2027-amapiano-vs-afrobeat' and value::jsonb ->> 'seo_titre' in ('Amapiano vs Afrobeat Night · Portimão 2027 | Makena', 'Amapiano vs Afrobeat Night · Afro Nation Week Portimão 2027', 'Amapiano vs Afrobeat Night');
update app_settings set value = (jsonb_set(value::jsonb, '{seo_titre}', to_jsonb('Brunch & Day Party · Afro Nation Festival Week Portimão 2027'::text)))::text, updated_at = now()
  where key = 'site:page:en:portimao-2027-brunch-day-party-june-13' and value::jsonb ->> 'seo_titre' in ('Brunch & Day Party · Portimão 2027 | Makena', 'Brunch & Day Party · Afro Nation Week Portimão 2027 | Makena', 'Brunch & Day Party');
update app_settings set value = (jsonb_set(value::jsonb, '{seo_titre}', to_jsonb('Brunch & Day Party · Afro Nation Festival Week Portimão 2027'::text)))::text, updated_at = now()
  where key = 'site:page:en:portimao-2027-brunch-day-party-june-6' and value::jsonb ->> 'seo_titre' in ('Brunch & Day Party · Portimão 2027 | Makena', 'Brunch & Day Party · Afro Nation Week Portimão 2027 | Makena', 'Brunch & Day Party');
update app_settings set value = (jsonb_set(value::jsonb, '{seo_titre}', to_jsonb('Makena Closing Night · Afro Nation Festival Week 2027'::text)))::text, updated_at = now()
  where key = 'site:page:en:portimao-2027-closing-night' and value::jsonb ->> 'seo_titre' in ('Makena Closing Night · Portimão 2027 | Makena', 'Makena Closing Night · Afro Nation Week Portimão 2027', 'Makena Closing Night');
update app_settings set value = (jsonb_set(value::jsonb, '{seo_titre}', to_jsonb('Official Festival Kick-Off'::text)))::text, updated_at = now()
  where key = 'site:page:en:portimao-2027-festival-kick-off' and value::jsonb ->> 'seo_titre' in ('Official Festival Kick-Off · Portimão 2027 | Makena');
update app_settings set value = (jsonb_set(value::jsonb, '{seo_titre}', to_jsonb('Red Flag Party · Afro Nation Festival Week Portimão 2027'::text)))::text, updated_at = now()
  where key = 'site:page:en:portimao-2027-red-flag-party' and value::jsonb ->> 'seo_titre' in ('Red Flag Party · Portimão 2027 | Makena', 'Red Flag Party · Afro Nation Week Portimão 2027 | Makena', 'Red Flag Party');
update app_settings set value = (jsonb_set(value::jsonb, '{seo_titre}', to_jsonb('RnB Day Party · Afro Nation Festival Week Portimão 2027'::text)))::text, updated_at = now()
  where key = 'site:page:en:portimao-2027-rnb-day-party' and value::jsonb ->> 'seo_titre' in ('RnB Day Party · Portimão 2027 | Makena', 'RnB Day Party · Afro Nation Week Portimão 2027 | Makena', 'RnB Day Party');
update app_settings set value = (jsonb_set(value::jsonb, '{seo_titre}', to_jsonb('Soca, Dancehall, Kompa & Reggaeton · Afro Nation Week 2027'::text)))::text, updated_at = now()
  where key = 'site:page:en:portimao-2027-soca-dancehall-kompa-reggaeton' and value::jsonb ->> 'seo_titre' in ('Soca, Dancehall, Kompa & Reggaeton · Portimão 2027', 'Soca · Dancehall · Kompa · Reggaeton Night');
update app_settings set value = (jsonb_set(value::jsonb, '{seo_titre}', to_jsonb('Sunday Funday · Afro Nation Festival Week Portimão 2027'::text)))::text, updated_at = now()
  where key = 'site:page:en:portimao-2027-sunday-funday' and value::jsonb ->> 'seo_titre' in ('Sunday Funday · Portimão 2027 | Makena', 'Sunday Funday · Afro Nation Week Portimão 2027 | Makena', 'Sunday Funday');
update app_settings set value = (jsonb_set(value::jsonb, '{seo_titre}', to_jsonb('Throwback 2000 Hits · Afro Nation Festival Week 2027'::text)))::text, updated_at = now()
  where key = 'site:page:en:portimao-2027-throwback-2000-hits' and value::jsonb ->> 'seo_titre' in ('Throwback 2000 Hits · Portimão 2027 | Makena', 'Throwback 2000 Hits · Afro Nation Week Portimão 2027', 'Throwback 2000 Hits');
update app_settings set value = (jsonb_set(value::jsonb, '{seo_titre}', to_jsonb('Welcome Party · Afro Nation Festival Week Portimão 2027'::text)))::text, updated_at = now()
  where key = 'site:page:en:portimao-2027-welcome-party' and value::jsonb ->> 'seo_titre' in ('Welcome Party · Portimão 2027 | Makena', 'Welcome Party · Afro Nation Week Portimão 2027 | Makena', 'Welcome Party');
update app_settings set value = (jsonb_set(value::jsonb, '{seo_titre}', to_jsonb('Afro Beats vs Amapiano · Afro Nation Festival Week 2026'::text)))::text, updated_at = now()
  where key = 'site:page:en:portimao-afro-beats-vs-amapiano' and value::jsonb ->> 'seo_titre' in ('Afro Beats vs Amapiano Portimão · festival week | Makena', 'Afro Beats vs Amapiano Portimão · Afro Nation week 2026', 'Afro Beats vs Amapiano');
update app_settings set value = (jsonb_set(value::jsonb, '{seo_titre}', to_jsonb('All Orange Day Party · Afro Nation Festival Week 2026'::text)))::text, updated_at = now()
  where key = 'site:page:en:portimao-all-orange-day-party' and value::jsonb ->> 'seo_titre' in ('All Orange Day Party Portimão · festival week | Makena', 'All Orange Day Party Portimão · Afro Nation week 2026', 'All Orange Day Party');
update app_settings set value = (jsonb_set(value::jsonb, '{seo_titre}', to_jsonb('All White Party · Afro Nation Festival Week Portimão 2026'::text)))::text, updated_at = now()
  where key = 'site:page:en:portimao-all-white-party' and value::jsonb ->> 'seo_titre' in ('All White Party Portimão · festival week | Makena', 'All White Party Portimão · Afro Nation week 2026 | Makena', 'All White Party');
update app_settings set value = (jsonb_set(value::jsonb, '{seo_titre}', to_jsonb('Makena Closing Party in Style · Afro Nation Festival Week'::text)))::text, updated_at = now()
  where key = 'site:page:en:portimao-closing-party' and value::jsonb ->> 'seo_titre' in ('Closing Party in Style · Portimão | Makena', 'Closing Party in Style Portimão · Afro Nation week 2026', 'Makena Closing Party in Style');
update app_settings set value = (jsonb_set(value::jsonb, '{seo_titre}', to_jsonb('Festival Kick OFF'::text)))::text, updated_at = now()
  where key = 'site:page:en:portimao-festival-kick-off' and value::jsonb ->> 'seo_titre' in ('Festival Kick OFF Portimão · festival week | Makena');
update app_settings set value = (jsonb_set(value::jsonb, '{seo_titre}', to_jsonb('French Connection · Afro Nation Festival Week Portimão 2026'::text)))::text, updated_at = now()
  where key = 'site:page:en:portimao-french-connection' and value::jsonb ->> 'seo_titre' in ('French Connection Portimão · festival week | Makena', 'French Connection Portimão · Afro Nation week 2026 | Makena', 'French Connection');
update app_settings set value = (jsonb_set(value::jsonb, '{seo_titre}', to_jsonb('Makena Boat Party · Afro Nation Festival Week Portimão 2026'::text)))::text, updated_at = now()
  where key = 'site:page:en:portimao-makena-boat-party' and value::jsonb ->> 'seo_titre' in ('Makena Boat Party Portimão · festival week | Makena', 'Makena Boat Party Portimão · Afro Nation week 2026 | Makena', 'Makena Boat Party');
update app_settings set value = (jsonb_set(value::jsonb, '{seo_titre}', to_jsonb('Red Flag Party · Afro Nation Festival Week Portimão 2026'::text)))::text, updated_at = now()
  where key = 'site:page:en:portimao-red-flag-party' and value::jsonb ->> 'seo_titre' in ('Red Flag Party Portimão · festival week | Makena', 'Red Flag Party Portimão · Afro Nation week 2026 | Makena', 'Red Flag Party');
update app_settings set value = (jsonb_set(value::jsonb, '{seo_titre}', to_jsonb('RnB & Old School Day Party · Afro Nation Festival Week 2026'::text)))::text, updated_at = now()
  where key = 'site:page:en:portimao-rnb-old-school' and value::jsonb ->> 'seo_titre' in ('RnB & Old School Day Party · Portimão | Makena', 'RnB & Old School Day Party Portimão · Afro Nation week 2026', 'RnB & Old School Day Party');
update app_settings set value = (jsonb_set(value::jsonb, '{seo_titre}', to_jsonb('SEXIEST PRE GAME · Afro Nation Festival Week Portimão 2026'::text)))::text, updated_at = now()
  where key = 'site:page:en:portimao-sexiest-pre-game' and value::jsonb ->> 'seo_titre' in ('SEXIEST PRE GAME Portimão · festival week | Makena', 'SEXIEST PRE GAME Portimão · Afro Nation week 2026 | Makena', 'SEXIEST PRE GAME');
update app_settings set value = (jsonb_set(value::jsonb, '{seo_titre}', to_jsonb('Soca X Reggaeton X Kompa Caribbean Energy · Afro Nation Week'::text)))::text, updated_at = now()
  where key = 'site:page:en:portimao-soca-reggaeton-kompa' and value::jsonb ->> 'seo_titre' in ('Soca × Reggaeton × Kompa Party · Portimão | Makena', 'Soca × Reggaeton × Kompa Party · Afro Nation week 2026', 'Soca X Reggaeton X Kompa Caribbean Energy');
update app_settings set value = (jsonb_set(value::jsonb, '{seo_titre}', to_jsonb('Welcome Party · Afro Nation Festival Week Portimão 2026'::text)))::text, updated_at = now()
  where key = 'site:page:en:portimao-welcome-party' and value::jsonb ->> 'seo_titre' in ('Welcome Party Portimão · festival week | Makena', 'Welcome Party Portimão · Afro Nation week 2026 | Makena', 'Welcome Party');
update app_settings set value = (jsonb_set(value::jsonb, '{seo_titre}', to_jsonb('Wet Dreams Pool Party · Afro Nation Festival Week 2026'::text)))::text, updated_at = now()
  where key = 'site:page:en:portimao-wet-dreams' and value::jsonb ->> 'seo_titre' in ('Wet Dreams Pool Party Portimão · festival week | Makena', 'Wet Dreams Pool Party Portimão · Afro Nation week 2026', 'Wet Dreams Pool Party');
update app_settings set value = (jsonb_set(value::jsonb, '{seo_titre}', to_jsonb('Where Tall People Meet · Afro Nation Festival Week 2026'::text)))::text, updated_at = now()
  where key = 'site:page:en:portimao-where-tall-people-meet' and value::jsonb ->> 'seo_titre' in ('Where Tall People Meet Portimão · festival week | Makena', 'Where Tall People Meet Portimão · Afro Nation week 2026', 'Where Tall People Meet');

-- Welcome Party (2026 et 2027) : mot « official » retiré de l'accroche et du texte, seulement si le champ n'a pas été modifié dans Admin.
update app_settings set value = (jsonb_set(value::jsonb, '{accroche}', to_jsonb('Festival week starts here. The Makena welcome night opens Portimão 2027.'::text)))::text, updated_at = now()
  where key = 'site:page:en:portimao-2027-welcome-party' and value::jsonb ->> 'accroche' in ('Festival week starts here. The official Makena welcome night opens Portimão 2027.');
update app_settings set value = (jsonb_set(value::jsonb, '{texte}', to_jsonb('Every week has a first night, and this is the one people still talk about on the flight home. On Saturday June 5th, Makena opens Portimão 2027 with the Welcome Party, from 10 PM till 4 AM.

Welcome Party is one of the Makena day and night parties in Portimão during Afro Nation week 2027, from June 5 to 13.

Makena has sold out editions in the Dominican Republic, Paris and Portimão. This is where the 2027 run starts, and where the tone for the whole week gets set.

The music moves between Afrobeats, Amapiano and Caribbean sounds all night. The crowd is curated, and most of the people in the room came to Portimão for the same reason you did.

The friends you spend the rest of the week with, you usually meet right here. By the end of the night you have a group chat, plans for the brunch and a reason to come back the next evening.

Tickets are sold in releases, and each release costs more than the last. If you''re coming for the week, the price of this night only goes up from here, so lock it in now.'::text)))::text, updated_at = now()
  where key = 'site:page:en:portimao-2027-welcome-party' and value::jsonb ->> 'texte' in ('Every week has a first night, and this is the one people still talk about on the flight home. On Saturday June 5th, Makena opens Portimão 2027 with the official Welcome Party, from 10 PM till 4 AM.

Welcome Party is one of the Makena day and night parties in Portimão during Afro Nation week 2027, from June 5 to 13.

Makena has sold out editions in the Dominican Republic, Paris and Portimão. This is where the 2027 run starts, and where the tone for the whole week gets set.

The music moves between Afrobeats, Amapiano and Caribbean sounds all night. The crowd is curated, and most of the people in the room came to Portimão for the same reason you did.

The friends you spend the rest of the week with, you usually meet right here. By the end of the night you have a group chat, plans for the brunch and a reason to come back the next evening.

Tickets are sold in releases, and each release costs more than the last. If you''re coming for the week, the price of this night only goes up from here, so lock it in now.', 'Every week has a first night, and this is the one people still talk about on the flight home. On Saturday June 5th, Makena opens Portimão 2027 with the official Welcome Party, from 10 PM till 4 AM.

Makena has sold out editions in the Dominican Republic, Paris and Portimão. This is where the 2027 run starts, and where the tone for the whole week gets set.

The music moves between Afrobeats, Amapiano and Caribbean sounds all night. The crowd is curated, and most of the people in the room came to Portimão for the same reason you did.

The friends you spend the rest of the week with, you usually meet right here. By the end of the night you have a group chat, plans for the brunch and a reason to come back the next evening.

Tickets are sold in releases, and each release costs more than the last. If you''re coming for the week, the price of this night only goes up from here, so lock it in now.');
update app_settings set value = (jsonb_set(value::jsonb, '{texte}', to_jsonb('After sold-out editions in the Dominican Republic and Paris with 1,000+ guests, Makena opened festival week in Carvoeiro with its welcome experience.'::text)))::text, updated_at = now()
  where key = 'site:page:en:portimao-welcome-party' and value::jsonb ->> 'texte' in ('After sold-out editions in the Dominican Republic and Paris with 1,000+ guests, Makena opened festival week in Carvoeiro with the official welcome experience.');
