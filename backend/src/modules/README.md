# Business modules

- business.ts: transactional catalogue, receiving, FIFO/serialized sales, payments, roles, salary/expense reports, team and settings.
- requests.ts: public enquiries/orders, validated private evidence, paid-bill acceptance checks.
- labels.ts: authorized Code 128 data and SVG generation.
- images.ts: bounded authenticated photo upload and published-only image retrieval.

lib/ owns database/auth, validation and shared policy. Route handlers live in frontend/src/app/api/. See docs/backend-implementation.md for what is implemented and what remains future work.
