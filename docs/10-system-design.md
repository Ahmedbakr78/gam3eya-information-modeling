# System Design: From the Book to a Platform

> Bonus deliverable: **6 services**, one architecture, one cross-service query, **4 design patterns**, the critical flow, roles and security -- every part tied to the Gam'eya story and the 14 entity classes of the E-R model.

The ≤ 8-page submission version is [`submission/system-design.pdf`](../submission/system-design.pdf); this page is the full version.

The database project answers *what is the book?* This document answers *who keeps which page, and how do the pages stay in agreement?* The model has 14 entity classes and 14 relations. The platform splits them by **business area, not by table**, so each service has one reason to change: identity, membership, the payout order, money, guarantees, audit. `swap_stage` is not an entity class; it is an internal scratch table of the swap trigger and lives inside the Schedule Service.

## 1. Services and table ownership

Six services. A service **owns** a table when it is the only writer; another service may keep a read-only copy fed by events, but never writes it.

| Service | Responsibility (one sentence) | Tables owned | Main operations |
|---|---|---|---|
| **Identity** | Owns every human who can act in the book -- member, organizer or guarantor -- and their verified identity. | `person` | register person, verify national ID, update contact, deactivate |
| **Circle** | Runs the life of a circle: who joined, which shares exist and who holds each one. | `circle`, `membership`, `share`, `share_transfer` | create circle, enroll member, issue share, approve dropout, transfer share |
| **Schedule** | Keeps the payout order and the monthly rounds that drive the cycle. | `turn`, `turn_swap`, `round` | set order, swap turns, open round, close round, report live order |
| **Payments** | Records every pound in and out and the obligations behind it. | `contribution`, `payment`, `penalty`, `payout` | raise contributions, record payment, post or waive penalty, release pot, statement |
| **Guarantee** | Tracks who stands behind whom, for how long, and what that backing is exposed to. | `guarantee` | register guarantee, compute exposure, call guarantee, release |
| **Audit & Notification** | Remembers every change to the book and tells the people who need to know. | `audit_event` | append event, answer "who changed what", send SMS/e-mail |

The ownership table, all 14 relations exactly once:

| Table | Owner | Table | Owner |
|---|---|---|---|
| `person` | Identity | `round` | Schedule |
| `circle` | Circle | `contribution` | Payments |
| `membership` | Circle | `payment` | Payments |
| `share` | Circle | `penalty` | Payments |
| `share_transfer` | Circle | `payout` | Payments |
| `turn` | Schedule | `guarantee` | Guarantee |
| `turn_swap` | Schedule | `audit_event` | Audit & Notification |

Guarantee is separate although it owns one table: it is the credit function, with its own lifecycle (active, released, called), projection (exposure over the period), consumers and privacy rules. Merging it into Circle would lock "who vouches for whom" behind "who is a member".

**Internal tables, not entity classes.** Each also has one owner: `swap_stage` (Schedule); in Payments the projections `membership_ref`, `person_ref`, `round_ref`, `guarantee_ref`, `statement_projection` and the `outbox`; `processed_events` in every consumer; `notification_queue` in Audit; the Redis cache in the Gateway.

**Where the 3NF boundaries cut.** Across services some foreign keys become references to another service's data. Three rules keep the meaning: the owner is authoritative; a copy is a read-only projection fed by events; a change to another service's data is a command to its owner. No cross-service `DELETE` or cascade: a membership is dropped with a status, a person is deactivated.

| Foreign key in the model | Crosses to | How it stays honest |
|---|---|---|
| `circle.organizer_id`, `share_transfer.approved_by_id`, `payout.received_by_person_id`, `guarantee.guarantor_person_id`, `audit_event.actor_person_id` | Identity | the service keeps `person_id`; the name is a copy from `PersonUpdated` |
| `turn.original_share_id`, `turn.current_share_id` | Circle | Schedule keeps `share_ref(share_id, circle_id, membership_id)` from `ShareIssued` / `ShareTransferred` |
| `contribution.round_id`, `payout.round_id` | Schedule | Payments keeps `round_ref(round_id, circle_id, due_date)` from `RoundOpened` |
| `contribution.share_id`, `contribution.responsible_membership_id`, `guarantee.membership_id` | Circle | an ID copy; Circle stays the source |
| `payment.guarantee_id` | Guarantee | `guarantee_ref(guarantee_id, membership_id, status, period)` from guarantee events |
| `audit_event.entity_id` | every service | polymorphic on purpose and **never** a foreign key: an audit row outlives what it describes |

## 2. Architecture

Solid arrows are **synchronous** request/response (HTTPS/REST at the edge, REST or gRPC between services, provider APIs). Dashed arrows are **asynchronous** domain events through the broker. Each service pairs with its own database; nothing is shared.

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

Three rings: clients reach one door; the door reaches the services synchronously; the services reach other services only through the broker or a direct call. Each service holds one database (SQL arrows); the broker carries every domain event to Audit & Notification, and the subscribers in §3 keep their copies. Two direct calls are named in §3 and left out of the picture so it stays readable: Circle → Identity (new person) and Payments → Guarantee (active guarantee check). The provider webhook enters through the gateway because it is an untrusted HTTP caller and must be signature-checked at the edge.

## 3. Communication between services

**The query: total owed by each member in each circle (Q2).** The money is in Payments (`contribution.amount_due`, `payment.amount`, unwaived `penalty.amount`). The membership is in Circle. The name is in Identity. So the query needs three services' data.

**Option A (API composition):** the gateway calls Payments for balances, Circle for memberships and Identity for names, then joins -- three round trips, N+1 risk, and it fails when Identity is down although the money is fine. **Option B (chosen, event-fed read model):** Payments keeps `membership_ref(membership_id, circle_id, person_id, status)` and `person_ref(person_id, full_name)`, fed by events, so the query is one local SQL statement -- bounded staleness (event lag) and some duplicated data.

Payments subscribes to `MembershipOpened`, `MembershipDropped`, `ShareTransferred` and `PersonUpdated`, so at query time the gateway calls **Payments only**:

```sql
SELECT m.circle_id, p.full_name,
       SUM(c.amount_due + COALESCE(pen.amount, 0) - COALESCE(paid.amount, 0)) AS owed
FROM contribution c
JOIN membership_ref m ON m.membership_id = c.responsible_membership_id
JOIN person_ref     p ON p.person_id     = m.person_id
LEFT JOIN (SELECT contribution_id, SUM(amount) amount FROM payment GROUP BY contribution_id) paid USING (contribution_id)
LEFT JOIN (SELECT contribution_id, SUM(amount) amount FROM penalty WHERE waived = 0 GROUP BY contribution_id) pen USING (contribution_id)
GROUP BY m.circle_id, p.person_id;
```

The result carries the last event it applied ("as of 12:04"), so the organizer knows it is near-real-time, not frozen. This is a CQRS projection: Payments owns the money facts and makes the join local.

**Direct calls and events.** Direct (request + response) where the caller needs an answer now:

| Direct call | Why it must be synchronous |
|---|---|
| Gateway → all six services | the client is waiting for an answer |
| Identity → identity provider | a login or national-ID check cannot be replayed later |
| Payments → payment provider | the charge must be confirmed before the receipt |
| Payments → Guarantee Service | a guarantor payment needs the guarantee active *now*; the replica is the fallback |
| Circle → Identity | a new person must exist before a membership points at them |

Asynchronous events, published as past-tense facts with an event id and aggregate version; consumers are idempotent (they ignore an event id already applied):

| Events | Producer → consumers | Why an event |
|---|---|---|
| `PersonRegistered`, `PersonUpdated` | Identity → Payments, Circle, Guarantee, Audit | others need a copy, not an answer |
| `MembershipOpened`, `MembershipDropped`, `ShareIssued`, `ShareTransferred` | Circle → Payments, Schedule, Guarantee, Audit | membership changed; readers catch up |
| `TurnSwapped`, `RoundOpened`, `RoundClosed` | Schedule → Payments, Audit | the order or collection window moved |
| `PaymentRecorded`, `PenaltyPosted`, `PenaltyWaived`, `PayoutReleased` | Payments → Guarantee, Audit, Notification | money happened; others react |
| `GuaranteeRegistered`, `GuaranteeCalled`, `GuaranteeReleased` | Guarantee → Payments, Audit | the backing changed |

## 4. Design patterns

Four patterns: two architectural (API Gateway, Publish–Subscribe) and two object-oriented (State, Strategy). Each solves a real problem in this story.

### 4.1 API Gateway (architectural)

**Problem.** Three clients (web, mobile, organizer admin), six services and a provider webhook. Without one door each client needs six addresses, auth schemes and retry policies, and the webhook has nowhere safe to land. **Where:** the edge, in front of all six services.

```mermaid
classDiagram
    direction LR
    class MemberWeb
    class MemberMobile
    class OrganizerAdmin
    class ApiGateway {
      +handle(request)
      -authenticate(jwt)
      -rateLimit(key)
      -route(path)
    }
    class IdentityRoute
    class CircleRoute
    class PaymentsRoute
    MemberWeb --> ApiGateway
    MemberMobile --> ApiGateway
    OrganizerAdmin --> ApiGateway
    ApiGateway --> IdentityRoute
    ApiGateway --> CircleRoute
    ApiGateway --> PaymentsRoute
```

The gateway authenticates and routes; it does not decide who may see which row (it has no rows). That check stays in the owning service (§6).

### 4.2 Publish–Subscribe (architectural)

**Problem.** Recording a payment must update the statement, audit log, guarantee exposure and SMS queue without Payments knowing them; synchronous calls would let a dead SMS provider block a payment. **Where:** Payments → broker → Audit, Guarantee, Notification; Circle → broker → Payments, Schedule.

```mermaid
classDiagram
    direction LR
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

The event row goes to an **outbox in the same transaction** as the payment: no "saved payment, lost event" and no "sent event, rolled-back payment". Delivery is at-least-once; consumers are idempotent.

### 4.3 State (object-oriented)

**Problem.** A round moves `scheduled` → `collecting` → `paid_out` → `closed`. A payment is legal while collecting and for late money after the pot was paid; a payout is legal once; a round closes after the pot is out. A `CHECK` on `round.status` cannot say which operation is allowed now. **Where:** Schedule Service, the `Round` aggregate.

```mermaid
classDiagram
    direction LR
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

The hard case is encoded: `Collecting.payOut()` is allowed, so the pot can be paid before every contribution arrives (the organizer carries the shortfall) while late payments are still accepted.

### 4.4 Strategy (object-oriented)

**Problem.** The late penalty is not one formula: per late day (circle rates 5, 10, 15), capped at 300 EGP in the sample, a flat fee, or nothing (`penalty_per_late_day = 0`). The rate is data on `circle`; the calculation is behaviour. **Where:** Payments Service, when a payment arrives after `round.due_date`.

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

The policy is chosen from circle settings and computed in one tested place; the database still enforces the invariants (amount > 0, one penalty per contribution, waiver needs a reason).

## 5. One critical flow

**A member pays the monthly contribution and the organizer's statement updates** (critical flow of Idea 6).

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

The **statement update is in the payment transaction**, so the organizer sees a correct number immediately; audit, exposure and SMS are **eventual** and cannot block the money. The charge carries the `Idempotency-Key`, so a retry returns receipt 2041 instead of charging twice.

**What if one service in the flow is down?**

| Down | Member sees | What is saved | Recovery |
|---|---|---|---|
| API Gateway | timeout / 502 | nothing | another gateway replica; client retries |
| Payments | 503 | nothing | retry with the same idempotency key; no partial write |
| `payments_db` | 503 | nothing (the transaction aborts) | retry; the outbox matches the payment; an approved provider charge is reconciled by key and provider reference |
| Payment provider | 502 "try again or pay cash" | nothing | retry, or the organizer records cash through the same command |
| Broker | 201 with receipt | payment + outbox row | relay retries with backoff; consumers catch up |
| Audit & Notification | 201 with receipt | payment | audit and SMS lag; replay the topic, dead-letter the SMS; idempotent consumers |
| Guarantee | 201 with receipt | payment | exposure is stale until it returns; it rebuilds from events |
| Redis | 401 only if the JWKS cache is cold | nothing | a cache miss reloads JWKS; rate limiting degrades, auth does not |

The rule: the money write is **atomic and local**, everything downstream is **retryable and idempotent**. A failure can delay a statement or an SMS; it cannot split a payment in half.

## 6. Security: roles, visibility, enforcement

Roles are not tables: a member, an organizer and a guarantor are the same human wearing different hats. Authorization resolves the hat from the relationship: `membership.person_id`, `circle.organizer_id`, `guarantee.guarantor_person_id`.

| Role | Where the model says so | Can see | Can do | Cannot |
|---|---|---|---|---|
| **Member** | `membership.person_id` | own circles, shares, contributions, payments, penalties, statement, turn position, public circle info | pay own contribution, upload receipt, request swap or transfer, read own statement | see other balances, waive a penalty, change the order |
| **Organizer** | `circle.organizer_id` | every member, balance, round, penalty and payout in the circles they organize | open/close rounds, record cash, approve swap or transfer, waive with a reason, release the pot | touch other circles, edit a posted payment (a correction is a new audited row) |
| **Guarantor** | `guarantee.guarantor_person_id` + period | exposure of the memberships they guarantee, and what they covered | pay for a guaranteed member, read the guarantee statement | see unrelated members, change guarantee terms alone |
| **Auditor** | staff role | all statements and `audit_event`, read-only | query and export | write anything |
| **Administrator** | staff role | accounts, circle settings, service health | create/suspend accounts, break-glass with a reason | edit money rows directly; every action is audited |

**Where the checks happen -- four layers, each doing only what it can do:**

1. **Identity provider** authenticates (password + OTP) and issues a JWT whose `sub` is the `person_id`; it never decides what that person may see.
2. **API Gateway** verifies signature and expiry against cached JWKS, rate-limits, routes and rejects anonymous calls; it does not check row ownership, because it has no rows.
3. **The owning service** checks authorization next to the data: `Payments.requireCanPay(actor, contribution)` accepts the responsible member, the organizer or an active guarantor; `Schedule.requireOrganizer(actor, circle)`; `Guarantee.requireGuarantor(actor, membership)`.
4. **The database** is the last line: keys, CHECKs and triggers reject an impossible row, `audit_event` is append-only, and every audit row records the actor.

Between services: mTLS, one database credential per service, broker ACLs per topic. For people: `national_id` encrypted at rest, phone numbers masked in logs, files reached only by signed URL.

---

**Traceability.** §1 ownership · §2 architecture · §3 cross-service query and events · §4 patterns · §5 critical flow · §6 security. The 14 entity classes are the 14 relations of [`04-logical-model.md`](04-logical-model.md); money rules are in [`01_schema.sql`](../sql/01_schema.sql).
