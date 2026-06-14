# Persistence schema

## Browser database

The web application creates an IndexedDB database named `visual-verilog-builder` with one object store:

| Store | Key | Index | Purpose |
| --- | --- | --- | --- |
| `projects` | `id` | `updatedAt` | Local autosave, explicit save, and local open operations |

## JSON project format

```json
{
  "schemaVersion": 1,
  "id": "uuid",
  "name": "AND Gate Demo",
  "moduleName": "and_gate_demo",
  "createdAt": "ISO-8601 timestamp",
  "updatedAt": "ISO-8601 timestamp",
  "nodes": [],
  "edges": []
}
```

Each schematic component is a React Flow node with an `id`, `type`, `position`, and `data` object. Each net is a React Flow edge with `source`, `sourceHandle`, `target`, and `targetHandle` fields.

## Suggested PostgreSQL schema for collaborative deployment

```sql
create table users (
  id uuid primary key,
  email text not null unique,
  display_name text not null,
  created_at timestamptz not null default now()
);

create table projects (
  id uuid primary key,
  owner_id uuid not null references users(id),
  name text not null,
  top_module text not null,
  schema_version integer not null,
  document jsonb not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table project_members (
  project_id uuid not null references projects(id) on delete cascade,
  user_id uuid not null references users(id) on delete cascade,
  role text not null check (role in ('viewer', 'editor', 'owner')),
  primary key (project_id, user_id)
);

create index projects_owner_updated_idx on projects(owner_id, updated_at desc);
```
