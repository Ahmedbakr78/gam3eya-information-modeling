# Gam'eya: System Design Document

Bonus deliverable, Information Modeling project (Idea 6, rotating savings circles). This is the submission version of at most 8 A4 pages; it condenses [`10-system-design.md`](10-system-design.md), which has the full text, all class diagrams and the query SQL.

The platform splits the 14 relations of the logical model by **business area, not by table**, into six services, so each service has one reason to change.

## 1. Services and their tables

A service **owns** a table when it is the only writer. Each of the 14 relations has exactly one owner, and each service has its own database.

| Service | Responsibility | Tables owned | Main operations |
|---|---|---|---|
| **Identity** | Every human who can act in the book, and their verified identity | `person` | register, verify national ID, update contact, deactivate |
| **Circle** | Life of a circle: who joined, which shares exist, who holds each one | `circle`, `membership`, `share`, `share_transfer` | create circle, enroll, issue share, approve dropout, transfer share |
| **Schedule** | Payout order and the monthly rounds | `turn`, `turn_swap`, `round` | set order, swap turns, open/close round, report live order |
| **Payments** | Every pound in and out and the obligations behind it | `contribution`, `payment`, `penalty`, `payout` | raise contributions, record payment, post/waive penalty, release pot, statement |
| **Guarantee** | Who stands behind whom, for how long, with what exposure | `guarantee` | register, compute exposure, call, release |
| **Audit & Notification** | Every change to the book, and who must be told | `audit_event` | append event, answer "who changed what", send SMS/e-mail |

Guarantee is separate although it owns one table: it is the credit function, with its own lifecycle, consumers and privacy rules. Internal tables also have one owner: `swap_stage` (Schedule); the projections `membership_ref`, `person_ref`, `round_ref`, `guarantee_ref`, `statement_projection` and the `outbox` (Payments); `processed_events` in every consumer; `notification_queue` (Audit); the Redis cache (Gateway).

**Foreign keys that cross a service boundary** become references. The owner is authoritative, a copy is a read-only projection fed by events, and a change to another service's data is a command to its owner. There is no cross-service `DELETE` or cascade.

| Foreign key in the model | Crosses to | How it stays honest |
|---|---|---|
| `circle.organizer_id`, `share_transfer.approved_by_id`, `payout.received_by_person_id`, `guarantee.guarantor_person_id`, `audit_event.actor_person_id` | Identity | keep `person_id`; the name is a copy from `PersonUpdated` |
| `turn.original_share_id`, `turn.current_share_id` | Circle | Schedule keeps `share_ref` from `ShareIssued` / `ShareTransferred` |
| `contribution.round_id`, `payout.round_id` | Schedule | Payments keeps `round_ref` from `RoundOpened` |
| `contribution.share_id`, `contribution.responsible_membership_id`, `guarantee.membership_id` | Circle | an ID copy; Circle stays the source |
| `payment.guarantee_id` | Guarantee | `guarantee_ref` from guarantee events |
| `audit_event.entity_id` | every service | polymorphic on purpose, **never** a foreign key |

## 2. Architecture diagram

Solid arrows are synchronous request/response; dashed arrows are asynchronous domain events through the broker.

```mermaid
flowchart LR
    subgraph CLIENTS["Clients"]
        WEB["Member web"]
        MOB["Member mobile"]
        ADM["Organizer admin"]
    end
    GW["API Gateway<br/>OIDC · rate limit · routing"]
    REDIS[("Redis cache<br/>JWKS · limits · directory")]
    subgraph SERVICES["Services -- one database each"]
        subgraph S1[" "]
            IDS["Identity Service"]
            IDDB[("identity_db")]
        end
        subgraph S2[" "]
            CS["Circle Service"]
            CDB[("circle_db")]
        end
        subgraph S3[" "]
            SCH["Schedule Service"]
            SDB[("schedule_db")]
        end
        subgraph S4[" "]
            PAY["Payments Service"]
            PDB[("payments_db")]
        end
        subgraph S5[" "]
            GUA["Guarantee Service"]
            GDB[("guarantee_db")]
        end
        subgraph S6[" "]
            AUD["Audit & Notification"]
            ADB[("audit_db")]
        end
    end
    BROKER{{"Message broker (Kafka)"}}
    IDP["Identity provider<br/>OTP · national ID"]
    PSP["Payment provider<br/>wallet · bank · InstaPay"]
    SMS["SMS / e-mail"]
    MAPS["Maps"]
    FILES[("File storage<br/>receipts · IDs")]
    WEB -->|"HTTPS/REST"| GW
    MOB -->|"HTTPS/REST"| GW
    ADM -->|"HTTPS/REST"| GW
    GW -->|"REST: profile"| IDS
    GW -->|"REST: circles"| CS
    GW -->|"REST: rounds"| SCH
    GW -->|"REST: payments"| PAY
    GW -->|"REST: guarantees"| GUA
    GW -->|"REST: audit"| AUD
    GW -->|"cache"| REDIS
    IDS -->|"SQL"| IDDB
    CS -->|"SQL"| CDB
    SCH -->|"SQL"| SDB
    PAY -->|"SQL"| PDB
    GUA -->|"SQL"| GDB
    AUD -->|"SQL"| ADB
    IDS -->|"OIDC"| IDP
    PAY -->|"charge, verify"| PSP
    AUD -->|"send"| SMS
    CS -->|"geocode"| MAPS
    PAY -->|"receipts"| FILES
    IDS -->|"ID scans"| FILES
    SERVICES -.->|"events: people, membership, round, money, guarantee"| BROKER
    BROKER -.->|"events for audit, SMS, projections"| AUD
```

The broker carries every domain event to Audit & Notification, and the subscribers in §3 keep their copies. Two direct calls named in §3 are left out of the picture for readability: Circle → Identity and Payments → Guarantee. The payment-provider webhook enters through the gateway, where its signature is checked.

## 3. Communication between services

**Direct calls**, where the caller needs an answer now:

| Direct call | Why it must be synchronous |
|---|---|
| Gateway → all six services | the client is waiting for an answer |
| Identity → identity provider | a login or national-ID check cannot be replayed later |
| Payments → payment provider | the charge must be confirmed before the receipt |
| Payments → Guarantee | a guarantor payment needs the guarantee active *now*; the replica is the fallback |
| Circle → Identity | a new person must exist before a membership points at them |

**Asynchronous events**, past-tense facts with an event id and aggregate version; consumers are idempotent:

| Events | Producer → consumers | Why an event |
|---|---|---|
| `PersonRegistered`, `PersonUpdated` | Identity → Payments, Circle, Guarantee, Audit | others need a copy, not an answer |
| `MembershipOpened`, `MembershipDropped`, `ShareIssued`, `ShareTransferred` | Circle → Payments, Schedule, Guarantee, Audit | membership changed; readers catch up |
| `TurnSwapped`, `RoundOpened`, `RoundClosed` | Schedule → Payments, Audit | the order or collection window moved |
| `PaymentRecorded`, `PenaltyPosted`, `PenaltyWaived`, `PayoutReleased` | Payments → Guarantee, Audit, Notification | money happened; others react |
| `GuaranteeRegistered`, `GuaranteeCalled`, `GuaranteeReleased` | Guarantee → Payments, Audit | the backing changed |

**A cross-service query: total owed by each member in each circle (Q2).** The money is in Payments, the membership in Circle and the name in Identity. API composition at the gateway would cost three round trips, risk N+1 and fail when Identity is down. The chosen design is an **event-fed read model** (a CQRS projection): Payments keeps `membership_ref` and `person_ref`, so the gateway calls Payments only and the join is one local SQL statement. The cost is bounded staleness (event lag, shown as "as of 12:04") and some duplicated data.

## 4. Design patterns

Two architectural and two object-oriented patterns, each solving a problem in this story.

| Pattern | Problem | Where and how |
|---|---|---|
| **API Gateway** (architectural) | Three clients, six services and a provider webhook would otherwise each need addresses, auth and retry rules | One door at the edge: authenticates, rate-limits, routes. It does not decide who may see which row; that stays in the owning service |
| **Publish–Subscribe** (architectural) | A payment must reach audit, guarantee exposure and SMS, and a dead SMS provider must not block it | Payments writes the event to an **outbox in the same transaction** as the payment; a relay publishes it to the broker. At-least-once delivery, idempotent consumers |
| **State** (object-oriented) | A round moves `scheduled` → `collecting` → `paid_out` → `closed`; a `CHECK` on the status cannot say which operation is allowed now | Schedule Service, `Round` aggregate. `Collecting.payOut()` is allowed (the organizer carries the shortfall) and late payments are still accepted after the pot is paid |
| **Strategy** (object-oriented) | The late penalty is not one formula: per late day, capped, a flat fee, or nothing | Payments Service: a `PenaltyPolicy` chosen from circle settings, computed in one tested place; the database still enforces the invariants |

<div class="pair" markdown="1">

```mermaid
classDiagram
    class MemberWeb
    class MemberMobile
    class OrganizerAdmin
    class ApiGateway {
      +handle(request)
      -authenticate(jwt)
      -rateLimit(key)
      -route(path)
    }
    class CircleRoute
    class PaymentsRoute
    MemberWeb --> ApiGateway
    MemberMobile --> ApiGateway
    OrganizerAdmin --> ApiGateway
    ApiGateway --> CircleRoute
    ApiGateway --> PaymentsRoute
```

```mermaid
classDiagram
    class PaymentService {
      +record(cmd)
    }
    class OutboxRelay {
      +publishPending()
    }
    class Broker
    class AuditListener {
      +onPaymentRecorded(e)
    }
    class GuaranteeListener {
      +onPaymentRecorded(e)
    }
    class NotificationListener {
      +onPaymentRecorded(e)
    }
    PaymentService --> OutboxRelay
    OutboxRelay --> Broker
    Broker --> AuditListener
    Broker --> GuaranteeListener
    Broker --> NotificationListener
```

</div>

<div class="pair" markdown="1">

```mermaid
classDiagram
    class Round {
      +open()
      +collect()
      +payOut()
      +close()
    }
    class RoundState {
      <<interface>>
      +canRecordPayment()
      +canPayOut()
      +canClose()
    }
    class Scheduled
    class Collecting
    class PaidOut
    class Closed
    Round --> RoundState
    RoundState <|.. Scheduled
    RoundState <|.. Collecting
    RoundState <|.. PaidOut
    RoundState <|.. Closed
```

```mermaid
classDiagram
    class PaymentService
    class PenaltyPolicy {
      <<interface>>
      +penalty(daysLate, amountDue, circle)
    }
    class PerDayPolicy
    class CappedPerDayPolicy
    class FlatFeePolicy
    class NoPenaltyPolicy
    PaymentService --> PenaltyPolicy
    PenaltyPolicy <|.. PerDayPolicy
    PenaltyPolicy <|.. CappedPerDayPolicy
    PenaltyPolicy <|.. FlatFeePolicy
    PenaltyPolicy <|.. NoPenaltyPolicy
```

</div>

## 5. The critical flow

**A member pays the monthly contribution and the organizer's statement updates.**

```mermaid
sequenceDiagram
    autonumber
    actor M as Member
    participant G as API Gateway
    participant P as Payments Service
    participant PSP as Payment provider
    participant D as payments_db
    participant B as Broker
    participant A as Audit & Notification Service
    participant U as Guarantee Service
    actor O as Organizer

    M->>G: POST /payments (Idempotency-Key, contribution 4411, 1000 EGP, wallet)
    G->>G: verify JWT (JWKS cache), role, rate limit
    G->>P: RecordPayment(command)
    P->>D: read contribution + membership copy
    P->>P: authorize payer, compute penalty = policy.penalty(daysLate, amountDue, circle)
    P->>PSP: charge(wallet, 1000 EGP, Idempotency-Key)
    PSP-->>P: approved (provider reference)
    P->>D: BEGIN
    P->>D: INSERT payment (receipt 2041)
    P->>D: INSERT penalty (150 EGP) if late
    P->>D: UPDATE statement_projection
    P->>D: INSERT outbox (PaymentRecorded, PenaltyPosted)
    P->>D: COMMIT
    P-->>G: 201 Created (receipt 2041, balance 0)
    G-->>M: receipt
    P->>B: outbox relay publishes PaymentRecorded
    B-->>A: PaymentRecorded
    A->>A: append audit_event, send SMS to member and organizer
    B-->>U: refresh exposure
    O->>G: GET /statements/circle/1
    G->>P: statement(circle 1)
    P-->>O: updated totals (as of 12:04)
```

The statement update is **in the payment transaction**, so the organizer sees a correct number immediately; audit, exposure and SMS are eventual. The `Idempotency-Key` makes a retry return receipt 2041 instead of charging twice.

**If one service in the flow is down:**

| Down | Member sees | What is saved | Recovery |
|---|---|---|---|
| API Gateway | timeout / 502 | nothing | another gateway replica; client retries |
| Payments | 503 | nothing | retry with the same idempotency key; no partial write |
| `payments_db` | 503 | nothing (the transaction aborts) | retry; an approved provider charge is reconciled by key and provider reference |
| Payment provider | 502 "try again or pay cash" | nothing | retry, or the organizer records cash through the same command |
| Broker | 201 with receipt | payment + outbox row | relay retries with backoff; consumers catch up |
| Audit & Notification | 201 with receipt | payment | audit and SMS lag; replay the topic, dead-letter the SMS |
| Guarantee | 201 with receipt | payment | exposure is stale until it returns; it rebuilds from events |
| Redis | 401 only if the JWKS cache is cold | nothing | a cache miss reloads JWKS; rate limiting degrades, auth does not |

## 6. Roles and security

Roles are not tables: a member, an organizer and a guarantor can be the same person. Authorization resolves the role from the relationship.

| Role | Where the model says so | Can see | Can do | Cannot |
|---|---|---|---|---|
| **Member** | `membership.person_id` | own circles, shares, contributions, payments, penalties, statement, turn position, public circle info | pay own contribution, upload receipt, request swap or transfer, read own statement | see other balances, waive a penalty, change the order |
| **Organizer** | `circle.organizer_id` | every member, balance, round, penalty and payout in the circles they organize | open/close rounds, record cash, approve swap or transfer, waive with a reason, release the pot | touch other circles, edit a posted payment (a correction is a new audited row) |
| **Guarantor** | `guarantee.guarantor_person_id` + period | exposure of the memberships they guarantee, and what they covered | pay for a guaranteed member, read the guarantee statement | see unrelated members, change guarantee terms alone |
| **Auditor** | staff role | all statements and `audit_event`, read-only | query and export | write anything |
| **Administrator** | staff role | accounts, circle settings, service health | create/suspend accounts, break-glass with a reason | edit money rows directly; every action is audited |

**Checks happen in four layers:**

1. **Identity provider** authenticates (password + OTP) and issues a JWT whose `sub` is the `person_id`; it never decides what that person may see.
2. **API Gateway** verifies signature and expiry against cached JWKS, rate-limits, routes and rejects anonymous calls; it does not check row ownership.
3. **The owning service** checks authorization next to the data: `Payments.requireCanPay(actor, contribution)` accepts the responsible member, the organizer or an active guarantor; `Schedule.requireOrganizer(actor, circle)`; `Guarantee.requireGuarantor(actor, membership)`.
4. **The database** is the last line: keys, CHECKs and triggers reject an impossible row, `audit_event` is append-only, and every audit row records the actor.

Between services: mTLS, one database credential per service, broker ACLs per topic. For people: `national_id` encrypted at rest, phone numbers masked in logs, files reached only by signed URL.
