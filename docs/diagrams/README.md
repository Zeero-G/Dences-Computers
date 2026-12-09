# System and business diagrams

Updated 9 December 2026. The current diagram describes the implemented single application. Target architecture and offline synchronization describe a future distributed installation. Order flow describes the intended staff process, supported by request review, paid-bill linkage and fulfilment states; there is no automatic bank or courier integration.

## Current connected application

[Mermaid source](current-system.mmd)

```mermaid
flowchart LR
  customer["Customer browser"] --> web["Next.js web and API server"]
  worker["Worker billing and orders"] --> web
  owner["Owner inventory and money"] --> web
  admin["Admin accounts and activity"] --> web
  web --> auth["Better Auth and role or shop policy"]
  auth --> modules["TypeScript business modules"]
  modules --> db[("PostgreSQL business data and private evidence")]
  modules --> outbox["Durable events awaiting future synchronization"]
  web --> printing["Bill PDF or printer and Code 128 labels"]
```

## Future distributed shop architecture

[Mermaid source](target-system.mmd)

```mermaid
flowchart TB
  customer["Customer storefront"] --> cloudWeb["Cloud Next.js web and API boundary"]
  staff["Protected owner and staff ERP"] --> cloudWeb
  cloudWeb --> modules["Shared TypeScript business modules"]
  modules --> cloudDb[("Cloud PostgreSQL and shop projections")]
  modules --> publicImages["Public product image storage"]
  modules --> evidence["Private evidence storage"]
  modules -->|"Allocation requests and acknowledgements"| computerHost["Computer shop stock authority"]
  modules -->|"Allocation requests and acknowledgements"| phoneHost["Phone shop stock authority"]
  computerTill["Computer shop tills and printer"] --> computerHost
  phoneTill["Phone shop tills and printer"] --> phoneHost
  computerHost --> computerDb[("Local PostgreSQL and durable outbox")]
  phoneHost --> phoneDb[("Local PostgreSQL and durable outbox")]
  computerHost -->|"Ordered idempotent events"| modules
  phoneHost -->|"Ordered idempotent events"| modules
```

## Customer order process

[Mermaid source](order-flow.mmd)

```mermaid
flowchart TD
  selection["Customer selects products"] --> request["Quotation or contact-order request"]
  request --> check["Staff checks final price and shop stock"]
  check --> stock{"Shop authority confirms allocation?"}
  stock -->|"No or offline"| pending["Pending availability confirmation"]
  pending --> check
  stock -->|"Yes"| instructions["Confirmed quotation and payment instructions"]
  instructions --> payment["Customer pays and may upload private receipt"]
  payment --> review["Owner or authorized worker checks actual payment"]
  review --> verified{"Full payment verified?"}
  verified -->|"No"| unresolved["Request correction or resolve exception"]
  unresolved --> review
  verified -->|"Yes"| accepted["Accept and prepare allocated order"]
  accepted --> delivery["Arrange delivery or pickup"]
  delivery --> handover["Record handover and completion"]
```

## Future offline synchronization

[Mermaid source](offline-sync.mmd)

```mermaid
sequenceDiagram
  participant till as Shop till
  participant localHost as Shop authority
  participant localDb as Local PostgreSQL
  participant printer as Receipt printer
  participant cloud as Cloud application
  till->>localHost: Submit sale with unique operation ID
  localHost->>localDb: Transactionally save sale, payment, stock and outbox
  localDb-->>localHost: Committed bill and shop sequence
  localHost-->>till: Immutable bill snapshot
  till->>printer: Print receipt while internet is unavailable
  loop When connected, retry pending events
    localHost->>cloud: Send ordered event with operation ID
    cloud->>cloud: Deduplicate and commit projection atomically
    cloud-->>localHost: Acknowledge committed event
    localHost->>localDb: Mark event delivered
  end
```
