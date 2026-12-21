# MawjaFlow — data model

## ER diagram

```
                              ┌──────────────────────┐
                              │   auth.users         │   (Supabase managed)
                              │  ────────────────    │
                              │  id  uuid  (PK)      │
                              │  email, password     │
                              └───────────┬──────────┘
                                          │ created_by / user_id
                                          │
              ┌───────────────────────────┴───────────────────────────┐
              │                                                       │
   ┌──────────┴───────────┐                             ┌────────────┴───────────┐
   │      businesses      │◄──── created_by ───────────│   business_members     │
   │  ──────────────────  │                             │  ────────────────────  │
   │  id           uuid PK│                             │  id           uuid PK  │
   │  name         text   │◄──── business_id ───────────│  business_id  uuid FK  │
   │  slug         text   │                             │  user_id      uuid FK  │
   │  currency    text    │                             │  role  member_role     │
   │  created_by  uuid FK │                             │         (owner|staff) │
   │  created_at / updated_at                            │  created_at            │
   └──────────┬───────────┘                             └────────────────────────┘
              │  business_id (every tenant table carries it)
   ┌──────────┴────────────┬──────────────────┬─────────────────┬──────────────────────┐
   │                       │                  │                 │                      │
┌──┴─────────────┐  ┌─────┴──────────┐  ┌────┴───────────┐  ┌──┴──────────────┐  ┌────┴──────────────┐
│    products     │  │    variants    │  │    locations    │  │     batches      │  │      tags         │
│  ─────────────  │  │  ────────────  │  │  ────────────  │  │  ──────────────  │  │  ───────────────  │
│ id      uuid PK │◄─┤ product_id FK  │  │ id     uuid PK  │  │ id      uuid PK  │  │ id       uuid PK  │
│ business_id FK │  │ business_id FK │  │ business_id FK │  │ business_id  FK  │  │ business_id  FK  │
│ name    text    │  │ sku      text  │  │ name    text    │  │ variant_id  FK   │  │ uid         text  │
│ category text   │  │ size     text  │  │ kind location_  │  │ location_id FK    │  │ short_id    text  │
│ description     │  │ colour   text  │  │ kind            │  │ lot_code    text  │  │ tag_url     text  │
│ image_url       │  │ cost  numeric  │  │                 │  │ qty     numeric  │  │ variant_id  FK   │
│ source_domain   │  │ price numeric  │  │                 │  │ expiry_date date │  │ batch_id    FK   │
│ source_url      │  │ barcode  text  │  │                 │  │                 │  │ status tag_status │
│ external_ref    │  │                 │  │                 │  │                 │  │ written_at       │
└─────────────────┘  └─────┬──────────┘  └────┬───────────┘  └───┬────────┬─────┘  └──────────────────┘
                           │                   │                  │        │
                           └───────────────────┴──────────────────┘        │
                                               │                           │
                                    ┌──────────┴──────────┐                │
                                    │  stock_movements    │                │
                                    │  ─────────────────  │                │
                                    │ id          uuid PK │                │
                                    │ business_id     FK  │                │
                                    │ variant_id      FK  │                │
                                    │ batch_id        FK  │                │
                                    │ location_id     FK  │                │
                                    │ type  movement_type  │                │
                                    │ qty          numeric │                │
                                    │ user_id          FK  │                │
                                    │ note             text│                │
                                    │ created_at timestamp│                │
                                    └─────────────────────┘                │
                                                                            │
                            batches ◄──────────────────────────────────────┘
```

## Relationships

| From         | To                 | Cardinality | Rule                                                  |
| ------------ | ------------------ | ----------- | ----------------------------------------------------- |
| `businesses` | `business_members` | 1 → n       | a membership row belongs to one business and one user |
| `auth.users` | `business_members` | 1 → n       | a user can be a member of several businesses          |
| `businesses` | `products`         | 1 → n       | products belong to one tenant                         |
| `products`   | `variants`         | 1 → n       | a product has the size / colour variants              |
| `businesses` | `locations`        | 1 → n       | shop, warehouse, …                                    |
| `variants`   | `batches`          | 1 → n       | a batch is one lot of one variant                     |
| `locations`  | `batches`          | 1 → n       | where the batch is stored                             |
| `variants`   | `tags`             | 1 → n       | a sticker points at one variant                       |
| `batches`    | `tags`             | 1 → n       | a sticker points at one batch                         |
| `variants`   | `stock_movements`  | 1 → n       | every movement is about one variant                   |
| `batches`    | `stock_movements`  | 1 → n       | every movement is about one batch                     |
| `auth.users` | `stock_movements`  | 1 → n       | who did the movement                                  |

## Tenant isolation

Every tenant table carries `business_id` and is protected twice:

1. **Row Level Security** filters every `select`, `insert`, `update` and `delete` by the
   membership of the caller (`public.is_business_member(business_id)`).
2. **Composite foreign keys** (`child.product_id, child.business_id` → `parent.id,
parent.business_id`) make a row that points at another tenant impossible, even for the
   table owner.

The RLS tests in `supabase/tests/rls_isolation_test.sql` prove both.

## Quantities

`batches.qty` is the current quantity and is maintained by the trigger
`stock_movements_apply` from the movement log, which is the source of truth:

| Movement  | `qty` means             | Effect on `batches.qty` |
| --------- | ----------------------- | ----------------------- |
| `receive` | received amount         | `+ qty`                 |
| `sell`    | sold amount             | `- qty`                 |
| `adjust`  | signed delta            | `+ qty`                 |
| `count`   | counted absolute amount | set to `qty`            |

`stock_movements` has no update and no delete policy: the log is append only, so the
accountant export always matches what happened.

## Deletion rules

- A product, variant or batch that has stock history cannot be deleted (`on delete restrict`),
  the history wins over the convenience.
- A location that still holds batches or movements cannot be deleted.
- A tag can be `retired` instead of deleted, the sticker stays traceable.
