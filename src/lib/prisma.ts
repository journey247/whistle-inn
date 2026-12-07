import { PrismaPg } from '@prisma/adapter-pg';
import { PrismaClient } from '../generated/prisma/client';

/**
 * Prisma 7 talks to Postgres through the `pg` driver (no query engine binary).
 * Nothing connects until the first query, so importing this during
 * `next build` needs no database.
 */
export function createPrismaClient(connectionString = process.env.DATABASE_URL): PrismaClient {
    const adapter = new PrismaPg({
        connectionString: connectionString && strictSsl(connectionString),
        // pg waits forever by default; Prisma 5 gave up after 5 s.
        connectionTimeoutMillis: 5_000,
    });
    return new PrismaClient({ adapter });
}

/**
 * Neon URLs say sslmode=require. Today pg already treats that as verify-full
 * (certificate checked) but warns that pg 9 will weaken it to libpq's meaning
 * (encrypted, certificate not checked). Asking for verify-full keeps the check.
 */
export function strictSsl(url: string): string {
    return url.replace(/([?&]sslmode=)(prefer|require|verify-ca)(?=&|$)/, '$1verify-full');
}

const globalForPrisma = globalThis as unknown as { prisma?: PrismaClient };

export const prisma = globalForPrisma.prisma ?? createPrismaClient();

if (process.env.NODE_ENV !== 'production') globalForPrisma.prisma = prisma;
