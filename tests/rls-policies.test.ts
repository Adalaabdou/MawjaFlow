import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { test } from 'node:test';

/**
 * The guard of the tenancy of the database.
 *
 * These tests read the text of the migrations: they do not talk to a database.
 * The real proof of the isolation is the pgTAP file
 * `supabase/tests/rls_isolation_test.sql`, these tests only make sure that a
 * table or a policy that breaks the rules cannot be added without the suite
 * saying it.
 */

/** One migration of the database. */
interface Migration {
  /** The name of the file of the migration. */
  file: string;
  /** The text of the migration, without its comments. */
  sql: string;
}

/** One policy of the database. */
interface Policy {
  /** The name of the policy. */
  name: string;
  /** The table the policy is on. */
  table: string;
  /** The operation of the policy: select, insert, update or delete. */
  command: string;
  /** The roles the policy is for, `public` when the policy names none. */
  roles: string[];
  /** The whole statement of the policy. */
  text: string;
  /** The file of the migration that holds the policy. */
  file: string;
}

/** The tables that must be readable by the signed in users. */
const TABLES_TO_READ = [
  'product_ideas',
  'businesses',
  'business_members',
  'products',
  'variants',
  'batches',
  'tags',
  'stock_movements',
];

/** The table of the businesses themselves: it is the only one without a business_id. */
const BUSINESS_TABLE = 'businesses';

/** Removes the comments of a text, so a commented line is never read as a rule. */
function stripComments(sql: string): string {
  return sql.replace(/--[^\n]*/g, ' ');
}

/** All the migrations of the database, in the order of their name. */
const migrations: Migration[] = readdirSync(new URL('../supabase/migrations/', import.meta.url))
  .filter((name) => name.endsWith('.sql'))
  .sort()
  .map((name) => ({
    file: name,
    sql: stripComments(
      readFileSync(new URL(`../supabase/migrations/${name}`, import.meta.url), 'utf8'),
    ),
  }));

/** The tables of the database, with the file of the migration that creates them. */
function findTables(): { name: string; file: string; body: string }[] {
  const tables: { name: string; file: string; body: string }[] = [];

  for (const migration of migrations) {
    const pattern = /create\s+table\s+(?:if\s+not\s+exists\s+)?public\.(\w+)\s*\(/gi;
    let match = pattern.exec(migration.sql);

    while (match) {
      const start = match.index + match[0].length;
      const end = migration.sql.indexOf(');', start);

      if (end === -1) {
        break;
      }

      tables.push({ name: match[1], file: migration.file, body: migration.sql.slice(start, end) });
      pattern.lastIndex = end;
      match = pattern.exec(migration.sql);
    }
  }

  return tables;
}

/** All the policies of the migrations. */
function findPolicies(): Policy[] {
  const policies: Policy[] = [];

  for (const migration of migrations) {
    const pattern = /create\s+policy\s+(\w+)\s+on\s+public\.(\w+)([\s\S]*?);/gi;
    let match = pattern.exec(migration.sql);

    while (match) {
      const tail = match[3];
      const forClause = /\bfor\s+(select|insert|update|delete|all)\b([\s\S]*)/i.exec(tail);
      const rolesText = forClause
        ? /\bto\s+([a-z_]+(?:\s*,\s*[a-z_]+)*)/i.exec(forClause[2])?.[1]
        : undefined;

      policies.push({
        name: match[1],
        table: match[2],
        command: forClause ? forClause[1].toLowerCase() : 'all',
        // A policy without a role is a policy for everybody.
        roles: rolesText
          ? rolesText
              .split(',')
              .map((role) => role.trim())
              .filter((role) => role !== '')
          : ['public'],
        text: match[0],
        file: migration.file,
      });

      pattern.lastIndex = match.index + match[0].length;
      match = pattern.exec(migration.sql);
    }
  }

  return policies;
}

const tables = findTables();
const policies = findPolicies();

/** The tables that carry the identifier of their business. */
const tenantTables = tables.filter((table) => /\bbusiness_id\b/.test(table.body));

/** True when the table holds the rows of a business. */
function isTenantTable(name: string): boolean {
  return name === BUSINESS_TABLE || tenantTables.some((table) => table.name === name);
}

/** The column that says which business a row belongs to. */
function businessColumn(table: string): string {
  return table === BUSINESS_TABLE ? 'id' : 'business_id';
}

/** True when the statement talks about the given column. */
function mentionsColumn(text: string, column: string): boolean {
  return new RegExp(`\\b${column}\\b`).test(text);
}

test('every table of a business has the Row Level Security turned on', () => {
  for (const table of tenantTables) {
    const enabled = migrations.some((migration) =>
      migration.sql.includes(`alter table public.${table.name} enable row level security`),
    );

    assert.ok(
      enabled,
      `${table.file}: the table public.${table.name} carries a business_id but the Row Level Security is not enabled`,
    );
  }
});

test('the policies of the tenant tables go through the helpers of the membership', () => {
  for (const policy of policies) {
    if (!isTenantTable(policy.table)) {
      continue;
    }

    const column = businessColumn(policy.table);

    if (!mentionsColumn(policy.text, column)) {
      continue;
    }

    const usesHelper =
      policy.text.includes('public.is_business_member(') ||
      policy.text.includes('public.is_business_owner(');

    assert.ok(
      usesHelper,
      `${policy.file}: the policy ${policy.name} on public.${policy.table} reads ${column} without public.is_business_member or public.is_business_owner`,
    );
  }
});

test('the tables of the business are readable by the signed in users', () => {
  for (const table of TABLES_TO_READ) {
    const policy = policies.find(
      (entry) =>
        entry.table === table &&
        entry.command === 'select' &&
        entry.roles.includes('authenticated'),
    );

    assert.ok(policy, `no select policy for authenticated on the table public.${table}`);
  }
});

test('no table of a business is open to the anonymous users', () => {
  for (const policy of policies) {
    if (!isTenantTable(policy.table)) {
      continue;
    }

    const open = policy.roles.includes('anon') || policy.roles.includes('public');

    assert.ok(
      !open,
      `${policy.file}: the policy ${policy.name} on public.${policy.table} is open to ${policy.roles.join(', ')}`,
    );
  }
});
