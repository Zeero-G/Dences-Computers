# Dences architecture

The public catalogue, protected staff workspace and PostgreSQL backend are connected. The broader distributed offline/cloud system remains a later increment.

- [Current connected application](current-system.md)
- [Implemented capabilities and limits](../backend-implementation.md)
- [Future distributed-shop architecture](target-system.md)
- [Diagrams](../diagrams/README.md)
- [Backend setup](../../backend/README.md)
- [Docker operation](../../infra/docker/README.md)
- [Verification record](../backend-verification.md)

The runtime is modular TypeScript in a Next.js web/server process, with PostgreSQL/Prisma and Better Auth. There is no Express service. Private evidence is currently PostgreSQL byte storage; S3 and distributed synchronization remain proposed.
