/**
 * Installs one Prisma major next to this file, writes a schema for the chosen database,
 * generates the client and creates the tables.
 *
 *   node setup.mjs <5|6|7> [sqlite|postgresql]
 *
 * PostgreSQL reads DATABASE_URL: point it at a new, EMPTY database. Nothing is ever reset here;
 * SQLite uses compat.db in this folder, which this script creates.
 */
import { execFileSync } from 'node:child_process';
import { rmSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const cwd = fileURLToPath(new URL('.', import.meta.url));
const major = process.argv[2] ?? '7';
const db = process.argv[3] ?? 'sqlite';
if (!['5', '6', '7'].includes(major) || !['sqlite', 'postgresql'].includes(db)) {
  console.error('usage: node setup.mjs <5|6|7> [sqlite|postgresql]');
  process.exit(1);
}
if (db === 'postgresql' && !process.env.DATABASE_URL) {
  console.error('DATABASE_URL is required for postgresql');
  process.exit(1);
}

const url = db === 'sqlite' ? 'file:./compat.db' : process.env.DATABASE_URL;
const env = { ...process.env, DATABASE_URL: url, CHECKPOINT_DISABLE: '1' };
const run = (cmd, args) => execFileSync(cmd, args, { cwd, env, stdio: 'inherit' });

for (const file of ['compat.db', 'schema.prisma', 'prisma.config.mjs']) {
  rmSync(new URL(file, import.meta.url), { force: true });
}

// Prisma 7 moved the connection URL out of the schema and requires a driver adapter.
const datasourceUrl = major === '7' ? '' : '\n  url      = env("DATABASE_URL")';
writeFileSync(
  new URL('schema.prisma', import.meta.url),
  `generator client {
  provider = "prisma-client-js"
}

datasource db {
  provider = "${db}"${datasourceUrl}
}

model User {
  id        Int      @id @default(autoincrement())
  email     String   @unique
  name      String?
  status    String
  createdAt DateTime
  profile   Profile?
  posts     Post[]
}

model Profile {
  id     Int    @id @default(autoincrement())
  bio    String
  size   Int
  userId Int    @unique
  user   User   @relation(fields: [userId], references: [id])
}

model Post {
  id       String @id
  title    String
  rating   Int
  authorId Int
  author   User   @relation(fields: [authorId], references: [id])
}

model Event {
  id   BigInt   @id
  at   DateTime @unique
  kind String
}
`,
);
if (major === '7') {
  writeFileSync(
    new URL('prisma.config.mjs', import.meta.url),
    `export default { schema: 'schema.prisma', datasource: { url: process.env.DATABASE_URL } };\n`,
  );
}

const adapter = db === 'sqlite' ? '@prisma/adapter-better-sqlite3' : '@prisma/adapter-pg';
const packages = [`prisma@${major}`, `@prisma/client@${major}`];
if (major === '7') packages.push(`${adapter}@${major}`);
run('npm', ['install', '--no-save', '--no-audit', '--no-fund', '--no-package-lock', ...packages]);
if (major === '7') {
  run('npx', ['prisma', 'generate']);
  run('npx', ['prisma', 'db', 'push']);
} else {
  run('npx', ['prisma', 'db', 'push', '--schema', 'schema.prisma']);
}
