-- =====================================================================
-- Panel de control · ProEvidence — esquema para Supabase
-- Pégalo completo en: Supabase > SQL Editor > New query > Run
-- =====================================================================

-- Una sola tabla guarda todo (productos, ventas, compras, etc.) como JSON.
create table if not exists public.registros (
  id          text primary key,
  coleccion   text not null,
  datos       jsonb not null,
  creado      timestamptz not null default now(),
  actualizado timestamptz not null default now()
);

create index if not exists registros_coleccion_idx on public.registros (coleccion);

-- Seguridad: solo usuarios con sesión iniciada pueden leer o escribir.
-- Sin sesión, la clave pública (anon) no puede ver ni un solo dato.
alter table public.registros enable row level security;

drop policy if exists "leer con sesion"     on public.registros;
drop policy if exists "insertar con sesion" on public.registros;
drop policy if exists "editar con sesion"   on public.registros;
drop policy if exists "borrar con sesion"   on public.registros;

create policy "leer con sesion"     on public.registros for select to authenticated using (true);
create policy "insertar con sesion" on public.registros for insert to authenticated with check (true);
create policy "editar con sesion"   on public.registros for update to authenticated using (true) with check (true);
create policy "borrar con sesion"   on public.registros for delete to authenticated using (true);

-- IMPORTANTE (ver LEEME.md, paso 4): desactiva "Allow new users to sign up"
-- en Authentication, o cualquier persona con tu URL podría crear una cuenta
-- y entrar a tus datos. Crea tu usuario a mano desde el panel de Supabase.
--
-- Opcional, más estricto: que SOLO tu correo tenga acceso (cambia el correo
-- y reemplaza "using (true)" / "with check (true)" por esta condición):
--   (auth.jwt() ->> 'email') = 'tu-correo@ejemplo.com'
