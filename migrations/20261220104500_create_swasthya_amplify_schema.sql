-- Swasthya Sanchar AI Amplify Gen 3 Schema & RLS Policies

create table public.app_users (
  id                             bigint generated always as identity primary key,
  auth_user_id                   text unique references auth."user"(id) on delete cascade,
  username                       text not null unique,
  email                          text not null default '',
  password_hash                  text not null,
  first_name                     text not null default '',
  last_name                      text not null default '',
  role                           text not null default 'patient' check (role in ('patient', 'healthcare_worker', 'doctor', 'caregiver', 'admin')),
  preferred_language             text not null default 'hi',
  gender                         text not null default '',
  date_of_birth                  text not null default '',
  age                            integer,
  phone_number                   text not null default '',
  blood_group                    text not null default '',
  village_or_town                text not null default '',
  district                       text not null default '',
  state                          text not null default '',
  pincode                        text not null default '',
  address                        text not null default '',
  emergency_contact_name         text not null default '',
  emergency_contact_phone        text not null default '',
  emergency_contact_relationship text not null default '',
  caregiver_name                 text not null default '',
  caregiver_mobile               text not null default '',
  abha_id                        text not null default '',
  abha_number                    text not null default '',
  metadata                       jsonb not null default '{}'::jsonb,
  created_at                     timestamptz not null default now()
);

create index app_users_role_idx on public.app_users (role);
create index app_users_abha_idx on public.app_users (abha_id);

alter table public.app_users enable row level security;

create policy "app_users_select_own" on public.app_users for select
  to authenticated using ((select auth.uid()) = auth_user_id);
create policy "app_users_insert_own" on public.app_users for insert
  to authenticated with check ((select auth.uid()) = auth_user_id);
create policy "app_users_update_own" on public.app_users for update
  to authenticated using ((select auth.uid()) = auth_user_id)
  with check ((select auth.uid()) = auth_user_id);
create policy "app_users_delete_own" on public.app_users for delete
  to authenticated using ((select auth.uid()) = auth_user_id);

grant select, insert, update, delete on public.app_users to authenticated;

create table public.medical_documents (
  id              bigint generated always as identity primary key,
  user_id         bigint not null references public.app_users(id) on delete cascade,
  title           text not null,
  document_type   text not null default 'prescription',
  hospital_name   text not null default '',
  doctor_name     text not null default '',
  record_date     text not null default '',
  diagnosis       text not null default '',
  language        text not null default 'hi',
  text_content    text not null default '',
  simplified_text text not null default '',
  translated_text text not null default '',
  medications     jsonb not null default '[]'::jsonb,
  swarm_report    jsonb not null default '{}'::jsonb,
  confidence      numeric(4,3) not null default 0.920,
  is_abnormal     boolean not null default false,
  abnormal_flags  jsonb not null default '[]'::jsonb,
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now()
);

create index medical_documents_user_idx on public.medical_documents (user_id);

alter table public.medical_documents enable row level security;

create policy "medical_documents_select_own" on public.medical_documents for select
  to authenticated using (
    exists (
      select 1 from public.app_users u
      where u.id = medical_documents.user_id and u.auth_user_id = (select auth.uid())
    )
  );
create policy "medical_documents_insert_own" on public.medical_documents for insert
  to authenticated with check (
    exists (
      select 1 from public.app_users u
      where u.id = medical_documents.user_id and u.auth_user_id = (select auth.uid())
    )
  );
create policy "medical_documents_update_own" on public.medical_documents for update
  to authenticated using (
    exists (
      select 1 from public.app_users u
      where u.id = medical_documents.user_id and u.auth_user_id = (select auth.uid())
    )
  )
  with check (
    exists (
      select 1 from public.app_users u
      where u.id = medical_documents.user_id and u.auth_user_id = (select auth.uid())
    )
  );
create policy "medical_documents_delete_own" on public.medical_documents for delete
  to authenticated using (
    exists (
      select 1 from public.app_users u
      where u.id = medical_documents.user_id and u.auth_user_id = (select auth.uid())
    )
  );

grant select, insert, update, delete on public.medical_documents to authenticated;

create table public.reminders (
  id                    bigint generated always as identity primary key,
  user_id               bigint not null references public.app_users(id) on delete cascade,
  document_id           bigint references public.medical_documents(id) on delete cascade,
  title                 text not null,
  notes                 text not null default '',
  time                  text not null default '08:00',
  start_date            date not null default current_date,
  end_date              date not null default (current_date + interval '5 days')::date,
  frequency             text not null default 'daily',
  dose_status           text not null default 'pending' check (dose_status in ('pending', 'taken', 'missed')),
  is_taken              boolean not null default false,
  active                boolean not null default true,
  acknowledged_at       timestamptz,
  caregiver_notified_at timestamptz,
  created_at            timestamptz not null default now()
);

create index reminders_user_idx on public.reminders (user_id);

alter table public.reminders enable row level security;

create policy "reminders_select_own" on public.reminders for select
  to authenticated using (
    exists (
      select 1 from public.app_users u
      where u.id = reminders.user_id and u.auth_user_id = (select auth.uid())
    )
  );
create policy "reminders_insert_own" on public.reminders for insert
  to authenticated with check (
    exists (
      select 1 from public.app_users u
      where u.id = reminders.user_id and u.auth_user_id = (select auth.uid())
    )
  );
create policy "reminders_update_own" on public.reminders for update
  to authenticated using (
    exists (
      select 1 from public.app_users u
      where u.id = reminders.user_id and u.auth_user_id = (select auth.uid())
    )
  )
  with check (
    exists (
      select 1 from public.app_users u
      where u.id = reminders.user_id and u.auth_user_id = (select auth.uid())
    )
  );
create policy "reminders_delete_own" on public.reminders for delete
  to authenticated using (
    exists (
      select 1 from public.app_users u
      where u.id = reminders.user_id and u.auth_user_id = (select auth.uid())
    )
  );

grant select, insert, update, delete on public.reminders to authenticated;

create table public.clinical_notes (
  id              bigint generated always as identity primary key,
  patient_user_id bigint not null references public.app_users(id) on delete cascade,
  author_user_id  bigint not null references public.app_users(id) on delete cascade,
  abha_id         text not null default '',
  triage_level    text not null default 'routine',
  note            text not null,
  vitals          jsonb not null default '{}'::jsonb,
  created_at      timestamptz not null default now()
);

create index clinical_notes_patient_idx on public.clinical_notes (patient_user_id);

alter table public.clinical_notes enable row level security;

create policy "clinical_notes_select_parties" on public.clinical_notes for select
  to authenticated using (
    exists (
      select 1 from public.app_users u
      where (u.id = clinical_notes.patient_user_id or u.id = clinical_notes.author_user_id)
        and u.auth_user_id = (select auth.uid())
    )
  );
create policy "clinical_notes_insert_author" on public.clinical_notes for insert
  to authenticated with check (
    exists (
      select 1 from public.app_users u
      where u.id = clinical_notes.author_user_id and u.auth_user_id = (select auth.uid())
    )
  );

grant select, insert on public.clinical_notes to authenticated;

create table public.emergency_sessions (
  id             bigint generated always as identity primary key,
  user_id        bigint references public.app_users(id) on delete set null,
  token          text not null unique,
  status         text not null default 'active',
  emergency_type text not null default 'Medical SOS',
  latitude       double precision,
  longitude      double precision,
  address_text   text not null default '',
  payload        jsonb not null default '{}'::jsonb,
  expires_at     timestamptz not null default (now() + interval '2 hours'),
  created_at     timestamptz not null default now()
);

create index emergency_sessions_token_idx on public.emergency_sessions (token);

alter table public.emergency_sessions enable row level security;

create policy "emergency_sessions_select_own" on public.emergency_sessions for select
  to authenticated using (
    exists (
      select 1 from public.app_users u
      where u.id = emergency_sessions.user_id and u.auth_user_id = (select auth.uid())
    )
  );
create policy "emergency_sessions_insert_own" on public.emergency_sessions for insert
  to authenticated with check (
    user_id is null or exists (
      select 1 from public.app_users u
      where u.id = emergency_sessions.user_id and u.auth_user_id = (select auth.uid())
    )
  );
create policy "emergency_sessions_update_own" on public.emergency_sessions for update
  to authenticated using (
    exists (
      select 1 from public.app_users u
      where u.id = emergency_sessions.user_id and u.auth_user_id = (select auth.uid())
    )
  )
  with check (
    exists (
      select 1 from public.app_users u
      where u.id = emergency_sessions.user_id and u.auth_user_id = (select auth.uid())
    )
  );

grant select, insert, update on public.emergency_sessions to authenticated;
