-- Ajoute la page /links à la liste des pages du site. Peut être relancé sans risque : rien ne change si elle y est déjà.
update public.app_settings
set value = (value::jsonb || '[{"id":"liens","modele":"liens","chemin":"/links","titre":"Links","statut":"publie"}]'::jsonb)::text,
    updated_at = now(), updated_by = 'sql-links'
where key = 'site:index'
  and jsonb_typeof(value::jsonb) = 'array'
  and not value::jsonb @> '[{"id":"liens"}]'
  and not value::jsonb @> '[{"chemin":"/links"}]'
returning jsonb_array_length(value::jsonb) as nombre_de_pages;
