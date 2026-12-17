# Conceptual E-R Diagram

> Notation: **crow's-foot** (Mermaid `erDiagram`), not Chen. Section 1 is the conceptual view; section 2 is the logical detail (entities with attributes).
> `||` = exactly one, `|o` = zero or one, `o{` = zero or more, `|{` = one or more.
> Read a line as: **left entity (left marker) -- right entity (right marker)**.

## 1. The picture at a glance

```mermaid
erDiagram
    PERSON ||--o{ CIRCLE : "organizes"
    PERSON ||--o{ MEMBERSHIP : "joins as"
    CIRCLE ||--|{ MEMBERSHIP : "has"
    CIRCLE ||--|{ SHARE : "owns"
    MEMBERSHIP ||--o{ SHARE : "holds"
    SHARE ||--o{ SHARE_TRANSFER : "moves by"
    MEMBERSHIP ||--o{ SHARE_TRANSFER : "transfers out"
    MEMBERSHIP ||--o{ SHARE_TRANSFER : "receives"
    PERSON ||--o{ SHARE_TRANSFER : "approves"
    CIRCLE ||--|{ TURN : "has"
    SHARE ||--o{ TURN : "is agreed on"
    SHARE ||--o{ TURN : "is live on"
    TURN ||--o{ TURN_SWAP : "is swapped in"
    PERSON ||--o{ TURN_SWAP : "agrees"
    CIRCLE ||--o{ TURN_SWAP : "contains (derived, via its turns)"
    CIRCLE ||--|{ ROUND : "has"
    TURN ||--o| ROUND : "is scheduled as"
    ROUND ||--o{ CONTRIBUTION : "collects"
    SHARE ||--o{ CONTRIBUTION : "owes"
    MEMBERSHIP ||--o{ CONTRIBUTION : "is responsible for"
    PERSON ||--o{ GUARANTEE : "gives"
    MEMBERSHIP ||--o{ GUARANTEE : "is backed by"
    GUARANTEE |o--o{ PAYMENT : "covers"
    CONTRIBUTION ||--o{ PAYMENT : "is settled by"
    PERSON ||--o{ PAYMENT : "pays"
    CONTRIBUTION ||--o{ PENALTY : "is charged"
    PENALTY |o--o{ PAYMENT : "is settled by"
    ROUND ||--o| PAYOUT : "is paid out by"
    PERSON ||--o{ PAYOUT : "receives"
    PERSON ||--o{ AUDIT_EVENT : "performs"
```

## 2. Logical detail -- entities with their main attributes

```mermaid
erDiagram
    PERSON {
        INTEGER person_id PK
        TEXT full_name
        TEXT phone UK
        TEXT national_id UK
        TEXT email
        TEXT joined_on
    }
    CIRCLE {
        INTEGER circle_id PK
        TEXT name UK
        REAL monthly_contribution
        REAL penalty_per_late_day
        TEXT start_date
        TEXT status
        INTEGER organizer_id FK
        TEXT notes
    }
    MEMBERSHIP {
        INTEGER membership_id PK
        INTEGER circle_id FK
        INTEGER person_id FK
        TEXT joined_on
        TEXT status
        TEXT dropped_on
    }
    SHARE {
        INTEGER share_id PK
        INTEGER circle_id FK
        INTEGER share_no
        INTEGER current_membership_id FK
        TEXT holder_since
    }
    SHARE_TRANSFER {
        INTEGER transfer_id PK
        INTEGER share_id FK
        INTEGER from_membership_id FK
        INTEGER to_membership_id FK
        TEXT transferred_on
        TEXT reason
        INTEGER approved_by_id FK
    }
    TURN {
        INTEGER turn_id PK
        INTEGER circle_id FK
        INTEGER turn_no
        INTEGER original_share_id FK
        INTEGER current_share_id FK
    }
    TURN_SWAP {
        INTEGER swap_id PK
        INTEGER turn_a_id FK
        INTEGER turn_b_id FK
        TEXT swapped_on
        TEXT reason
        INTEGER agreed_by_id FK
    }
    ROUND {
        INTEGER round_id PK
        INTEGER circle_id FK
        INTEGER turn_id FK
        INTEGER round_no
        TEXT due_date
        REAL pot_amount
        TEXT status
        TEXT closed_on
    }
    CONTRIBUTION {
        INTEGER contribution_id PK
        INTEGER round_id FK
        INTEGER share_id FK
        INTEGER responsible_membership_id FK
        REAL amount_due
    }
    GUARANTEE {
        INTEGER guarantee_id PK
        INTEGER guarantor_person_id FK
        INTEGER membership_id FK
        TEXT started_on
        TEXT ended_on
        TEXT status
        TEXT note
    }
    PAYMENT {
        INTEGER payment_id PK
        INTEGER contribution_id FK
        REAL amount
        TEXT paid_on
        TEXT method
        INTEGER paid_by_person_id FK
        INTEGER guarantee_id FK
        INTEGER penalty_id FK
        TEXT receipt_no UK
        TEXT note
    }
    PENALTY {
        INTEGER penalty_id PK
        INTEGER contribution_id FK
        REAL amount
        TEXT reason
        TEXT imposed_on
        INTEGER waived
        TEXT waived_reason
    }
    PAYOUT {
        INTEGER payout_id PK
        INTEGER round_id FK
        REAL amount
        TEXT paid_on
        TEXT method
        INTEGER received_by_person_id FK
        TEXT note
    }
    AUDIT_EVENT {
        INTEGER event_id PK
        TEXT happened_at
        INTEGER actor_person_id FK
        TEXT action
        TEXT entity
        INTEGER entity_id
        TEXT details
    }

    PERSON ||--o{ CIRCLE : organizes
    PERSON ||--o{ MEMBERSHIP : joins
    CIRCLE ||--|{ MEMBERSHIP : has
    CIRCLE ||--|{ SHARE : owns
    MEMBERSHIP ||--o{ SHARE : holds
    SHARE ||--o{ SHARE_TRANSFER : moves
    MEMBERSHIP ||--o{ SHARE_TRANSFER : transfers_out
    MEMBERSHIP ||--o{ SHARE_TRANSFER : receives
    PERSON ||--o{ SHARE_TRANSFER : approves
    CIRCLE ||--|{ TURN : has
    SHARE ||--o{ TURN : agreed_on
    SHARE ||--o{ TURN : live_on
    TURN ||--o{ TURN_SWAP : swapped
    PERSON ||--o{ TURN_SWAP : agrees
    CIRCLE ||--o{ TURN_SWAP : contains_derived
    CIRCLE ||--|{ ROUND : has
    TURN ||--o| ROUND : scheduled
    ROUND ||--o{ CONTRIBUTION : collects
    SHARE ||--o{ CONTRIBUTION : owes
    MEMBERSHIP ||--o{ CONTRIBUTION : responsible
    PERSON ||--o{ GUARANTEE : gives
    MEMBERSHIP ||--o{ GUARANTEE : backed
    GUARANTEE |o--o{ PAYMENT : covers
    CONTRIBUTION ||--o{ PAYMENT : settled
    PERSON ||--o{ PAYMENT : pays
    CONTRIBUTION ||--o{ PENALTY : charged
    PENALTY |o--o{ PAYMENT : settled
    ROUND ||--o| PAYOUT : paid_out
    PERSON ||--o{ PAYOUT : receives
    PERSON ||--o{ AUDIT_EVENT : performs
```

## 3. How to read the tricky cardinalities

| Relationship | Reading |
|--------------|---------|
| `TURN ||--o| ROUND` | Every round is exactly one turn; a turn has at most one round (exactly one when the schedule is complete). |
| `GUARANTEE |o--o{ PAYMENT` | A payment may be covered by zero or one guarantee; a guarantee may cover zero or more payments. |
| `MEMBERSHIP ||--o{ SHARE` | A share is held by exactly one membership; a membership may hold zero shares after transferring its last one. |
| `SHARE ||--o{ TURN` | Every turn points to exactly one agreed share and exactly one live share; a share may sit on zero, one or more turns over the history (in our data each share sits on exactly one turn). See R6. |
| `ROUND ||--o| PAYOUT` | A round is paid out at most once; every payout belongs to exactly one round. |

## 4. Relationship sentences

The full two-sentence description of all 24 relationships (must/may, one/one or more) is in
[`01-solution-document.md` §6](01-solution-document.md#6-relationships-each-as-two-sentences).
