// Zero-dependency Prisma config shipped in the runtime image so the global
// `prisma` CLI can run `migrate deploy`. DATABASE_URL comes from the platform.
export default {
  schema: "prisma/schema.prisma",
  migrations: { path: "prisma/migrations" },
  datasource: { url: process.env.DATABASE_URL },
};
