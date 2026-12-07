// Prisma CLI settings (generate, migrate). Prisma 7 no longer reads .env by
// itself; loading it here keeps the CLI's old behaviour exactly.
import 'dotenv/config';
import { defineConfig } from 'prisma/config';

export default defineConfig({
    schema: 'prisma/schema.prisma',
    migrations: { path: 'prisma/migrations' },
    datasource: {
        // Not env(): that throws when unset, and `prisma generate` in CI runs
        // without a database.
        url: process.env.DATABASE_URL ?? '',
    },
});
