# System Design: From the Book to a Platform

> The database project answers *what is the book?* This document answers *who keeps which page, and how do the pages stay in agreement?*
> It is the bonus deliverable: 6 services, one architecture, one cross-service query, 6 design patterns, the payment flow and the security model -- every part tied to the Gam'eya story and to the 14 entity classes of the E-R model.

The model has 14 entity classes and 14 relations. A real Gam'eya platform does not put all of them in one process, for the same reason the organizer's notebook is not one page: identity, membership, the payout order, money, guarantees and audit change for different reasons, at different speeds, by different people. The rule for the split is **business area, not table**: one service per reason to change. `swap_stage` is not an entity class -- it is an internal scratch table used by the swap trigger -- so it lives inside the Schedule Service and is not counted below.

## 1. Services and table ownership

Six services. A service **owns** a table if it is the only writer of that table; another service may keep a read-only copy, but never writes it.

| Service | One-sentence responsibility | Entity classes / tables it owns | Main operations |
|---|---|---|---|
| **Identity** | Owns every human who can act in the book -- member, organizer or guarantor -- and their verified identity. | `person` | register person, verify national ID, update phone/e-mail, deactivate, resolve person |
| **Circle** | Runs the life of a circle: who joined, which shares exist and who holds each one. | `circle`, `membership`, `share`, `share_transfer` | create circle, enroll member, issue share, approve dropout, transfer share, list members |
| **Schedule** | Keeps the payout order and the monthly rounds that drive the cycle. | `turn`, `turn_swap`, `round` | set initial order, swap two turns, open round, close round, report live order |
| **Payments** | Records every pound in and out and the obligations behind it. | `contribution`, `payment`, `penalty`, `payout` | raise contributions, record payment, post penalty, waive penalty, release pot, statement |
| **Guarantee** | Tracks who stands behind whom, for how long, and what that backing is exposed to. | `guarantee` | register guarantee, compute exposure, call guarantee, release |
| **Audit & Notification** | Remembers every change to the book and tells the people who need to know. | `audit_event` | append event, answer "who changed what", send SMS/e-mail, receipt notice |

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

Why Guarantee is its own service although it owns one table: it is the credit function, not a membership detail. It has its own lifecycle (active, released, called), its own projection (exposure over the guarantee period), its own consumers (Payments, the audit projection) and its own data-sensitivity rules. Merging it into Circle would put "who vouches for whom and what they may lose" behind the same lock as "who is a member", which is exactly the coupling the service split is meant to remove.

**Where the 3NF boundaries cut.** In one database every relationship is a foreign key. Across services some of those keys become references to another service's data. The model's meaning is preserved by three rules: the owner is authoritative; a copy is a read-only projection fed by events; a change to someone else's data is a command to its owner, never a direct write.

| Foreign key in the model | Crosses to | How it stays honest |
|---|---|---|
| `circle.organizer_id`, `share_transfer.approved_by_id`, `payout.received_by_person_id`, `guarantee.guarantor_person_id`, `audit_event.actor_person_id` | Identity | the service stores the `person_id`; the name is a projection from `PersonUpdated` |
| `turn.original_share_id`, `turn.current_share_id` | Circle | Schedule keeps `share_ref(share_id, circle_id, membership_id)` from `ShareIssued` / `ShareTransferred` |
| `contribution.round_id` | Schedule | Payments keeps `round_ref(round_id, circle_id, due_date)` from `RoundOpened` |
| `contribution.share_id`, `contribution.responsible_membership_id`, `guarantee.membership_id`, `payout.round_id` | Circle / Schedule | the ID is copied at the moment it matters; the owner remains the source |
| `payment.guarantee_id` | Guarantee | Payments keeps `guarantee_ref(guarantee_id, membership_id, status, period)` from guarantee events |
| `audit_event.entity_id` | every service | deliberately polymorphic and **never** a foreign key: an audit row must survive the deletion of what it describes |

No cross-service `DELETE` and no cascading delete between services; a membership is dropped with a status, a person is deactivated, a circle is cancelled. Within one service the original keys, checks and triggers still apply unchanged.

## 2. Architecture

Solid arrows are **synchronous** request/response (HTTPS/REST at the edge, REST or gRPC between services, provider APIs outside). Dashed arrows are **asynchronous** messages (events through the broker). Every service has its own datastore; nothing shares a database.

```mermaid
flowchart TB
    subgraph CLIENTS["Clients"]
        WEB["Member web"]
        MOB["Member mobile"]
        ADM["Organizer admin"]
    end

    GW["API Gateway<br/>OIDC auth · rate limit · routing"]

    subgraph CACHE["Cache"]
        REDIS[("Redis<br/>JWKS · rate limit · directory · statement cache")]
    end

    subgraph SERVICES["Services -- one database each"]
        IDS["Identity Service"]
        IDDB[("identity_db")]
        CS["Circle Service"]
        CDB[("circle_db")]
        SCH["Schedule Service"]
        SDB[("schedule_db")]
        PAY["Payments Service"]
        PDB[("payments_db")]
        GUA["Guarantee Service"]
        GDB[("guarantee_db")]
        AUD["Audit & Notification Service"]
        ADB[("audit_db")]
    end

    BROKER{{"Message broker (Kafka)"}}

    subgraph EXTERNAL["External systems"]
        IDP["Identity provider<br/>OTP · national ID"]
        PSP["Payment provider<br/>wallet · bank · InstaPay"]
        SMS["SMS / e-mail"]
        MAPS["Maps"]
        FILES[("File storage<br/>receipts · ID scans · agreements")]
    end

    WEB -->|"HTTPS / REST"| GW
    MOB -->|"HTTPS / REST"| GW
    ADM -->|"HTTPS / REST"| GW

    GW -->|"REST: login, profile"| IDS
    GW -->|"REST: circles, members, shares"| CS
    GW -->|"REST: turns, swaps, rounds"| SCH
    GW -->|"REST: payments, balances, statements"| PAY
    GW -->|"REST: guarantees, exposure"| GUA
    GW -->|"REST: audit log, notifications"| AUD
    GW -.->|"cache read / write"| REDIS

    IDS --> IDDB
    CS --> CDB
    SCH --> SDB
    PAY --> PDB
    GUA --> GDB
    AUD --> ADB

    IDS -->|"OIDC"| IDP
    PAY -->|"charge, verify"| PSP
    PSP -->|"signed webhook"| GW
    AUD -->|"send"| SMS
    ADM -->|"open meeting point"| MAPS
    PAY -->|"receipt PDF"| FILES
    IDS -->|"ID scans"| FILES

    IDS -.->|"PersonRegistered / PersonUpdated"| BROKER
    CS -.->|"MembershipOpened / ShareIssued / ShareTransferred"| BROKER
    SCH -.->|"TurnSwapped / RoundOpened / RoundClosed"| BROKER
    PAY -.->|"PaymentRecorded / PenaltyPosted / PayoutReleased"| BROKER
    GUA -.->|"GuaranteeRegistered / GuaranteeCalled"| BROKER
    BROKER -.->|"every event"| AUD
    BROKER -.->|"membership, share, round, guarantee copies"| PAY
    BROKER -.->|"share and membership events"| SCH
    BROKER -.->|"payment and penalty events"| GUA
```

Read the diagram as three rings: clients reach exactly one door; the door reaches services synchronously; services reach each other only through the broker or a named direct call. The payment provider's webhook also enters through the gateway, because it is an untrusted HTTP caller like any other and must be signature-checked at the edge.

## 3. Communication between services

**The query: total owed by each member in each circle (Q2).** The money is in Payments (`contribution.amount_due`, `payment.amount`, `penalty.amount` where not waived). The membership -- which person is in which circle -- is in Circle. The name is in Identity. So the query needs three services' data.

Two ways to answer it:

| Option | How | Cost |
|---|---|---|
| **A. API composition** | Gateway calls Payments for balances, Circle for memberships, Identity for names, then joins | three round trips, an N+1 risk, and the query fails when Identity is down even though the money is fine |
| **B. Event-fed read model** (chosen) | Payments keeps `membership_ref(membership_id, circle_id, person_id, status)` and `person_ref(person_id, full_name)`, updated from events; the query is one local SQL statement in Payments | bounded staleness (the event lag); some duplicated data |

We choose **B**. Payments subscribes to `MembershipOpened`, `MembershipDropped`, `ShareTransferred` and `PersonUpdated`, so at query time the gateway calls **Payments only**:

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

The statement is stamped with the last event it has applied ("as of 12:04"), so the organizer knows it is a near-real-time answer, not a frozen one. This is a projection in the CQRS sense: Payments owns the money facts, and the projection makes the join local.

**Who talks directly, and who sends events.**

| Direct (request + response) | Why it must be synchronous |
|---|---|
| Gateway → all six services | the client is waiting for an answer |
| Identity → identity provider | a login or national-ID check cannot be replayed later |
| Payments → payment provider | a charge must be confirmed before the receipt is issued |
| Payments → Guarantee (only when a guarantor pays) | the guarantee must be active *now*; the replica is the fallback when the call fails |
| Circle → Identity (only when enrolling a brand-new person) | the person must exist before a membership points at them |

| Asynchronous (events through the broker) | Producer → consumers | Why it is an event |
|---|---|---|
| `PersonRegistered`, `PersonUpdated` | Identity → Payments, Circle, Guarantee, Audit | other services need a copy, not an answer |
| `MembershipOpened`, `MembershipDropped`, `ShareIssued`, `ShareTransferred` | Circle → Payments, Schedule, Guarantee, Audit | the membership changed; readers catch up |
| `TurnSwapped`, `RoundOpened`, `RoundClosed` | Schedule → Payments, Audit | the order or the collection window moved |
| `PaymentRecorded`, `PenaltyPosted`, `PenaltyWaived`, `PayoutReleased` | Payments → Guarantee, Audit, Notification | money happened; other services react |
| `GuaranteeRegistered`, `GuaranteeCalled`, `GuaranteeReleased` | Guarantee → Payments, Audit | the backing changed |

Event names are past-tense facts from the story, never commands: `PaymentRecorded`, not `UpdateStatement`. Each event carries an event id and the version of the aggregate, and every consumer is idempotent (it ignores an event id it has already applied).

## 4. Design patterns

Six patterns: three architectural, three object-oriented. Each one names a real problem in this story, not a generic benefit.

### 4.1 API Gateway (architectural)

**Problem.** Three clients (member web, member mobile, organizer admin), six services and a payment-provider webhook. Without one door, every client needs six addresses, six auth schemes and six retry policies; the webhook has nowhere safe to land.

**Where.** The edge, in front of all six services.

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

The gateway authenticates and routes; it deliberately does **not** decide whether this member may see that contribution -- it does not have the rows. That check stays in the owning service (§6).

### 4.2 Database per Service (architectural)

**Problem.** In the notebook one clerk writes everything. If six services wrote the same 14 relations, the penalty trigger and the statement query would fight over the same rows, one team's migration would break another, and a dead SMS provider could lock the money table.

**Where.** `identity_db`, `circle_db`, `schedule_db`, `payments_db`, `guarantee_db`, `audit_db` -- one per service in §1.

```mermaid
classDiagram
    class IdentityService
    class CircleService
    class PaymentsService
    class IdentityDb
    class CircleDb
    class PaymentsDb
    IdentityService --> IdentityDb : owns
    CircleService --> CircleDb : owns
    PaymentsService --> PaymentsDb : owns
    CircleService ..> PaymentsService : MembershipOpened
```

The 3NF relations already group by meaning -- people, circle, time, money, trust, audit -- so the database boundary follows the model's own clusters. The cost is the cross-service references in §1; the benefit is that the one-penalty trigger and the statement query live in Payments, while a swap never touches money.

### 4.3 Publish–Subscribe (architectural)

**Problem.** Recording a payment must update the statement (same service), the audit log, the guarantee exposure and the SMS queue -- without Payments knowing any of them. If Payments called each one synchronously, a dead SMS provider would block a member's payment.

**Where.** Payments → broker → Audit, Guarantee, Notification; Circle → broker → Payments, Schedule.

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

The relay is the detail that makes it safe: the event row is written to an **outbox in the same transaction** as the payment, so there is no "payment saved but event lost" and no "event sent but payment rolled back". Delivery is at-least-once; consumers are idempotent.

### 4.4 State (object-oriented)

**Problem.** A round is `scheduled`, `collecting`, `paid_out` or `closed`. A payment is legal while collecting (and for late money after the pot was paid), a payout is legal once, a round closes after the pot is out. The database has `round.status` with a CHECK, but a status column cannot say *which operation is allowed now*.

**Where.** Schedule Service, the `Round` aggregate around `round.status`.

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

The transitions encode the story's hard case: the pot may be paid before every contribution arrives, because the organizer carries the shortfall. So `Collecting.payOut()` is allowed, and the round becomes `PaidOut` while late payments are still accepted. With a string `if` every operation would repeat the same switch, and adding a state (say `disputed`) would mean editing all of them.

### 4.5 Strategy (object-oriented)

**Problem.** The late penalty is not one formula. A circle can charge per late day, cap it (the sample caps at 300 EGP), charge a flat fee, or charge nothing (`penalty_per_late_day = 0`). The rate is data on `circle`; the calculation is behaviour.

**Where.** Payments Service, when a payment arrives after `round.due_date`.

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

The policy is chosen from the circle's settings, computed in one tested place, and the database still enforces the invariants (amount > 0, one posted penalty per contribution, waiver needs a reason). A `CASE` inside the trigger would work for one formula and become unmaintainable for four.

### 4.6 Adapter (object-oriented)

**Problem.** Money arrives as cash from the organizer, a bank transfer, a wallet payment or a guarantor's payment, and each outside provider has its own API, its own status codes and its own webhook format. The domain must not speak their JSON.

**Where.** Payments (`PaymentGateway` port), Notification (`SmsGateway`, `EmailGateway`), Identity (`NationalIdVerifier`).

```mermaid
classDiagram
    class PaymentService
    class PaymentGateway {
      <<interface>>
      +charge(amount, ref)
      +verify(webhook)
    }
    class InstapayAdapter
    class WalletAdapter
    class BankTransferAdapter
    class CashAdapter
    PaymentService --> PaymentGateway
    PaymentGateway <|.. InstapayAdapter
    PaymentGateway <|.. WalletAdapter
    PaymentGateway <|.. BankTransferAdapter
    PaymentGateway <|.. CashAdapter
```

Cash is an adapter too: it "charges" nothing outside but produces a receipt the organizer signs. Adding a provider is a new class, not a change to `recordPayment`; the `payment.method` CHECK still limits what can be stored.

## 5. One critical flow

**A member pays the monthly contribution and the organizer's statement updates** (the critical flow assigned to this idea).

```mermaid
sequenceDiagram
    autonumber
    actor M as Member
    participant G as API Gateway
    participant P as Payments Service
    participant D as payments_db
    participant B as Broker
    participant A as Audit & Notification Service
    participant U as Guarantee Service
    actor O as Organizer

    M->>G: POST /payments (Idempotency-Key, contribution 4411, 1000 EGP, wallet)
    G->>G: verify JWT (JWKS cache), role, rate limit
    G->>P: RecordPayment(command)
    P->>D: read contribution + membership copy
    P->>P: authorize payer, compute penalty = policy.lateFee(daysLate)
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

Two things happen at different speeds on purpose: the **statement update is in the payment transaction** (the organizer sees a correct number immediately), while audit, exposure and SMS are **eventual** and cannot block the money. The client retries with the same `Idempotency-Key`, so a retried request returns receipt 2041 instead of charging twice.

**What if one service in the flow is down?**

| Down | Member sees | What is saved | Recovery |
|---|---|---|---|
| API Gateway | timeout / 502 | nothing | another gateway replica; client retries |
| Payments | 503 | nothing | retry with the same idempotency key; no partial write |
| `payments_db` | 503 | nothing (the transaction aborts) | retry; the outbox is consistent with the payment |
| Broker | 201 with receipt | payment + outbox row | relay retries with backoff; consumers catch up; no event lost |
| Audit & Notification | 201 with receipt | payment | audit and SMS lag; replay the topic, dead-letter the SMS; consumers are idempotent |
| Guarantee | 201 with receipt | payment | exposure is stale until it returns; it rebuilds from events |
| Redis | 401 only if the JWKS cache is cold | nothing | cache miss reloads JWKS; rate limiting degrades, auth does not |

The rule behind the table: the money write is **atomic and local**, everything downstream is **retryable and idempotent**. A failure can delay a statement or an SMS; it cannot split a payment in half.

## 6. Security: roles, visibility, enforcement

Roles are not tables -- the model already decided that a member, an organizer and a guarantor are the same human wearing different hats. Authorization resolves the hat from the relationship: `membership.person_id`, `circle.organizer_id`, `guarantee.guarantor_person_id`.

| Role | Where the model says so | Can see | Can do | Cannot |
|---|---|---|---|---|
| **Member** | `membership.person_id` | own circles, shares, contributions, payments, penalties, statement, turn position, public circle info | pay own contribution, upload receipt, request swap or transfer, read own statement | see other members' balances, waive a penalty, change the order |
| **Organizer** | `circle.organizer_id` | every member, balance, round, penalty and payout in the circles they organize | open/close rounds, record cash, approve swap or transfer, waive with a reason, release the pot | touch circles they do not organize, edit a posted payment (a correction is a new audited row) |
| **Guarantor** | `guarantee.guarantor_person_id` + period | exposure of the memberships they guarantee, and what they have covered | pay for a guaranteed member, read the guarantee statement | see unrelated members, change guarantee terms alone |
| **Auditor** | staff role | all statements and `audit_event`, read-only | query and export | write anything |
| **Administrator** | staff role | accounts, circle settings, service health | create/suspend accounts, break-glass with a reason | edit money rows directly; every action is audited |

**Where the checks happen -- four layers, each doing only what it can do:**

1. **Identity provider** authenticates (password + OTP) and issues a JWT whose `sub` is the `person_id`. It never decides what that person may see.
2. **API Gateway** verifies signature and expiry against cached JWKS, applies rate limits, routes, and rejects anonymous calls. It does not check row ownership, because it does not have the rows.
3. **The owning service** checks authorization next to the data: `Payments.requireCanPay(actor, contribution)` accepts the responsible member, the circle's organizer or an active guarantor; `Schedule.requireOrganizer(actor, circle)`; `Guarantee.requireGuarantor(actor, membership)`. This is where the story's roles become a decision.
4. **The database** is the last line: keys, CHECKs and triggers still reject an impossible row, `audit_event` is append-only (no UPDATE/DELETE grant), and every audit row records the actor.

Between services: mTLS and per-service database credentials, broker ACLs per topic. For people: `national_id` is encrypted at rest, phone numbers are masked in logs, and file storage (ID scans, receipts, agreements) is reached only by signed URL.

---

**Traceability.** Services and ownership §1 · architecture §2 · cross-service query and event catalogue §3 · patterns §4 · critical flow and failure table §5 · roles and enforcement §6. The 14 entity classes are the 14 relations of [`04-logical-model.md`](04-logical-model.md); the money rules that stay in SQL are in [`01_schema.sql`](../sql/01_schema.sql).
