import 'server-only';
import { PrismaClient } from '@prisma/client';

// One client per server process. In development, keep it on globalThis so hot reloads
// don't open a new connection pool every time a file changes.
const globalForPrisma = globalThis as unknown as { prisma?: PrismaClient };

export const db =
  globalForPrisma.prisma ??
  new PrismaClient({
    log: process.env.NODE_ENV === 'development' ? ['warn', 'error'] : ['error'],
  });

if (process.env.NODE_ENV !== 'production') globalForPrisma.prisma = db;
