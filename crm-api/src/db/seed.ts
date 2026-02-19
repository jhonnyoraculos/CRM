import bcrypt from "bcryptjs";
import type { Pool, PoolClient } from "pg";
import { pool } from "./pool.js";
import { ensureSchema } from "./schema.js";

type Queryable = Pool | PoolClient;

type SeedOptions = {
  reset?: boolean;
};

const toIso = (daysOffset: number) =>
  new Date(Date.now() + daysOffset * 86400000).toISOString();

const customers = [
  {
    id: "c1",
    ownerId: "u-vendas",
    name: "Construtora Alpha",
    email: "compras@alpha.com",
    phone: "(11) 98888-1111",
    createdAt: toIso(-20),
  },
  {
    id: "c2",
    ownerId: "u-vendas-2",
    name: "Loja Madeiras Sul",
    email: "contato@maderiasul.com",
    phone: "(41) 97777-2222",
    createdAt: toIso(-20),
  },
  {
    id: "c3",
    ownerId: "u-vendas",
    name: "Fabrica Horizonte",
    email: "suprimentos@horizonte.com",
    phone: "(31) 96666-3333",
    createdAt: toIso(-20),
  },
  {
    id: "c4",
    ownerId: "u-vendas-3",
    name: "Marcenaria Classica",
    email: "compras@marcenariaclassica.com",
    phone: "(21) 95555-4444",
    createdAt: toIso(-800),
  },
  {
    id: "c5",
    ownerId: "u-vendas",
    name: "Construtora Delta",
    email: "suprimentos@delta.com",
    phone: "(51) 94444-1010",
    createdAt: toIso(-55),
  },
  {
    id: "c6",
    ownerId: "u-vendas-2",
    name: "Atacadista Prime",
    email: "compras@prime.com",
    phone: "(62) 93333-2020",
    createdAt: toIso(-34),
  },
  {
    id: "c7",
    ownerId: "u-vendas-2",
    name: "Moveis Aurora",
    email: "contato@aurora.com",
    phone: "(48) 92222-3030",
    createdAt: toIso(-120),
  },
  {
    id: "c8",
    ownerId: "u-vendas-3",
    name: "Planejados Nobre",
    email: "compras@nobre.com",
    phone: "(71) 91111-4040",
    createdAt: toIso(-220),
  },
  {
    id: "c9",
    ownerId: "u-vendas-3",
    name: "Decor Plus",
    email: "suprimentos@decorplus.com",
    phone: "(85) 90000-5050",
    createdAt: toIso(-60),
  },
];

const sales = [
  {
    id: "s1",
    customerId: "c1",
    sellerId: "u-vendas",
    amount: 12000,
    status: "Fechada",
    date: toIso(-1),
    items: ["MDF branco 15mm", "Ferragem corredica"],
  },
  {
    id: "s2",
    customerId: "c3",
    sellerId: "u-vendas",
    amount: 9800,
    status: "Fechada",
    date: toIso(-3),
    items: ["MDF carvalho 18mm", "Ferragem dobradica"],
  },
  {
    id: "s3",
    customerId: "c5",
    sellerId: "u-vendas",
    amount: 14500,
    status: "Em andamento",
    date: toIso(-8),
    items: ["MDF cru 18mm", "Perfil de aluminio"],
  },
  {
    id: "s4",
    customerId: "c2",
    sellerId: "u-vendas-2",
    amount: 4500,
    status: "Em andamento",
    date: toIso(-2),
    items: ["MDF carvalho 18mm"],
  },
  {
    id: "s5",
    customerId: "c6",
    sellerId: "u-vendas-2",
    amount: 12500,
    status: "Fechada",
    date: toIso(-6),
    items: ["MDF branco 15mm", "Ferragem pistao"],
  },
  {
    id: "s6",
    customerId: "c4",
    sellerId: "u-vendas-3",
    amount: 6000,
    status: "Perdida",
    date: toIso(-4),
    items: ["MDF cru 18mm", "Corredica telescopica"],
  },
  {
    id: "s7",
    customerId: "c1",
    sellerId: "u-vendas",
    amount: 9200,
    status: "Fechada",
    date: toIso(-70),
    items: ["MDF branco 15mm", "Ferragem dobradica"],
  },
  {
    id: "s8",
    customerId: "c2",
    sellerId: "u-vendas-2",
    amount: 15300,
    status: "Fechada",
    date: toIso(-120),
    items: ["MDF branco 15mm", "MDF cru 18mm", "Ferragem corredica"],
  },
  {
    id: "s9",
    customerId: "c8",
    sellerId: "u-vendas-3",
    amount: 21000,
    status: "Fechada",
    date: toIso(-360),
    items: ["MDF carvalho 18mm", "MDF branco 15mm", "Ferragem pistao"],
  },
  {
    id: "s10",
    customerId: "c4",
    sellerId: "u-vendas-3",
    amount: 16700,
    status: "Fechada",
    date: toIso(-500),
    items: ["MDF branco 15mm", "Ferragem dobradica"],
  },
];

const activities = [
  {
    id: "a1",
    customerId: "c1",
    sellerId: "u-vendas",
    type: "Ligacao",
    date: toIso(0),
    notes: "Confirmar prazo de entrega.",
  },
  {
    id: "a2",
    customerId: "c2",
    sellerId: "u-vendas-2",
    type: "Visita",
    date: toIso(1),
    notes: "Apresentar nova linha de MDF.",
  },
  {
    id: "a3",
    customerId: "c3",
    sellerId: "u-vendas",
    type: "Follow-up",
    date: toIso(3),
    notes: "Enviar proposta revisada.",
  },
  {
    id: "a4",
    customerId: "c4",
    sellerId: "u-vendas-3",
    type: "Ligacao",
    date: toIso(-1),
    notes: "Reativar cliente com condicao especial.",
  },
  {
    id: "a5",
    customerId: "c8",
    sellerId: "u-vendas-3",
    type: "Follow-up",
    date: toIso(2),
    notes: "Oferecer mix MDF branco e ferragens.",
  },
];

const proposals = [
  {
    id: "p1",
    customerId: "c1",
    sellerId: "u-vendas",
    title: "Orcamento linha premium MDF + ferragens",
    status: "Enviada",
    validUntil: toIso(7),
    discount: 500,
    margin: 8,
    notes: "Cliente pediu condicao para fechamento ainda neste mes.",
    items: [
      { name: "MDF branco 15mm", quantity: 40, unitPrice: 120 },
      { name: "Ferragem corredica", quantity: 80, unitPrice: 18 },
    ],
  },
  {
    id: "p2",
    customerId: "c2",
    sellerId: "u-vendas-2",
    title: "Reposicao de MDF carvalho",
    status: "Aprovada",
    validUntil: toIso(5),
    discount: 0,
    margin: 6,
    notes: "Aprovada por telefone, aguardando faturamento externo.",
    items: [{ name: "MDF carvalho 18mm", quantity: 25, unitPrice: 178 }],
  },
  {
    id: "p3",
    customerId: "c8",
    sellerId: "u-vendas-3",
    title: "Recuperacao de carteira - mix recorrente",
    status: "Rascunho",
    validUntil: toIso(10),
    discount: 800,
    margin: 5,
    notes: "Preparar condicao especial para reativacao.",
    items: [
      { name: "MDF branco 15mm", quantity: 20, unitPrice: 130 },
      { name: "Ferragem pistao", quantity: 40, unitPrice: 22 },
    ],
  },
];

const customerNotes = [
  {
    id: "n1",
    customerId: "c1",
    sellerId: "u-vendas",
    note: "Cliente prioriza entrega rapida e costuma fechar pedido acima de R$ 10 mil.",
  },
  {
    id: "n2",
    customerId: "c8",
    sellerId: "u-vendas-3",
    note: "Contato perdeu recorrencia nos ultimos meses; sugerir kit com MDF + ferragens.",
  },
];

export const seedDatabase = async (db: Queryable, options: SeedOptions = {}) => {
  await ensureSchema(db);

  if (options.reset) {
    await db.query(
      "TRUNCATE TABLE customer_notes, proposals, activities, sales, customers, seller_goals, goals, users RESTART IDENTITY CASCADE;",
    );
  }

  const adminHash = await bcrypt.hash("123456", 10);
  const sellerHash = await bcrypt.hash("123456", 10);

  await db.query(
    `
      INSERT INTO users (id, name, email, password_hash, role, nickname, avatar_url)
      VALUES
        ('u-admin', 'Administrador', 'admin@empresa.com', $1, 'admin', 'admin', 'https://i.pravatar.cc/150?u=admin'),
        ('u-vendas', 'Vendedor 1', 'vendas@empresa.com', $2, 'seller', 'Leo Vendas', 'https://i.pravatar.cc/150?u=vendas1'),
        ('u-vendas-2', 'Vendedor 2', 'vendas2@empresa.com', $2, 'seller', 'Bruno Comercial', 'https://i.pravatar.cc/150?u=vendas2'),
        ('u-vendas-3', 'Vendedor 3', 'vendas3@empresa.com', $2, 'seller', 'Ana Relacionamento', 'https://i.pravatar.cc/150?u=vendas3')
      ON CONFLICT (email) DO UPDATE
        SET name = EXCLUDED.name,
            password_hash = EXCLUDED.password_hash,
            role = EXCLUDED.role;
    `,
    [adminHash, sellerHash],
  );

  for (const customer of customers) {
    await db.query(
      `
        INSERT INTO customers (id, name, email, phone, created_at, owner_id)
        VALUES ($1, $2, $3, $4, $5, $6)
        ON CONFLICT (id) DO UPDATE
          SET name = EXCLUDED.name,
              email = EXCLUDED.email,
              phone = EXCLUDED.phone,
              created_at = EXCLUDED.created_at,
              owner_id = EXCLUDED.owner_id;
      `,
      [
        customer.id,
        customer.name,
        customer.email,
        customer.phone,
        customer.createdAt,
        customer.ownerId,
      ],
    );
  }

  for (const sale of sales) {
    const defaultStageId =
      sale.status === "Fechada"
        ? "stg-fechada"
        : sale.status === "Perdida"
          ? "stg-perdida"
          : "stg-qualificacao";
    const defaultProbability = sale.status === "Fechada" ? 100 : sale.status === "Perdida" ? 0 : 20;
    const expectedCloseDate =
      sale.status === "Em andamento"
        ? new Date(new Date(sale.date).getTime() + 15 * 86400000).toISOString()
        : sale.date;

    await db.query(
      `
        INSERT INTO sales (
          id, customer_id, seller_id, amount, status, date, stage_id, expected_close_date, probability, items
        )
        VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)
        ON CONFLICT (id) DO UPDATE
          SET customer_id = EXCLUDED.customer_id,
              seller_id = EXCLUDED.seller_id,
              amount = EXCLUDED.amount,
              status = EXCLUDED.status,
              date = EXCLUDED.date,
              stage_id = EXCLUDED.stage_id,
              expected_close_date = EXCLUDED.expected_close_date,
              probability = EXCLUDED.probability,
              items = EXCLUDED.items;
      `,
      [
        sale.id,
        sale.customerId,
        sale.sellerId,
        sale.amount,
        sale.status,
        sale.date,
        defaultStageId,
        expectedCloseDate,
        defaultProbability,
        sale.items,
      ],
    );
  }

  for (const activity of activities) {
    await db.query(
      `
        INSERT INTO activities (id, customer_id, seller_id, type, date, notes)
        VALUES ($1, $2, $3, $4, $5, $6)
        ON CONFLICT (id) DO UPDATE
          SET customer_id = EXCLUDED.customer_id,
              seller_id = EXCLUDED.seller_id,
              type = EXCLUDED.type,
              date = EXCLUDED.date,
              notes = EXCLUDED.notes;
      `,
      [
        activity.id,
        activity.customerId,
        activity.sellerId,
        activity.type,
        activity.date,
        activity.notes,
      ],
    );
  }

  for (const proposal of proposals) {
    const subtotal = proposal.items.reduce((sum, item) => sum + item.quantity * item.unitPrice, 0);
    const total = Number((Math.max(subtotal - proposal.discount, 0) * (1 + proposal.margin / 100)).toFixed(2));

    await db.query(
      `
        INSERT INTO proposals (
          id, customer_id, seller_id, title, status, valid_until,
          discount, margin, subtotal, total, items, notes, created_at, updated_at
        )
        VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11::jsonb, $12, NOW(), NOW())
        ON CONFLICT (id) DO UPDATE
          SET customer_id = EXCLUDED.customer_id,
              seller_id = EXCLUDED.seller_id,
              title = EXCLUDED.title,
              status = EXCLUDED.status,
              valid_until = EXCLUDED.valid_until,
              discount = EXCLUDED.discount,
              margin = EXCLUDED.margin,
              subtotal = EXCLUDED.subtotal,
              total = EXCLUDED.total,
              items = EXCLUDED.items,
              notes = EXCLUDED.notes,
              updated_at = NOW();
      `,
      [
        proposal.id,
        proposal.customerId,
        proposal.sellerId,
        proposal.title,
        proposal.status,
        proposal.validUntil,
        proposal.discount,
        proposal.margin,
        subtotal,
        total,
        JSON.stringify(proposal.items),
        proposal.notes,
      ],
    );
  }

  for (const note of customerNotes) {
    await db.query(
      `
        INSERT INTO customer_notes (id, customer_id, seller_id, note, created_at)
        VALUES ($1, $2, $3, $4, NOW())
        ON CONFLICT (id) DO UPDATE
          SET customer_id = EXCLUDED.customer_id,
              seller_id = EXCLUDED.seller_id,
              note = EXCLUDED.note;
      `,
      [note.id, note.customerId, note.sellerId, note.note],
    );
  }

  await db.query("UPDATE customers SET owner_id = 'u-vendas' WHERE owner_id IS NULL;");
  await db.query(
    `
      UPDATE sales s
      SET seller_id = COALESCE(s.seller_id, c.owner_id, 'u-vendas')
      FROM customers c
      WHERE s.customer_id = c.id
        AND s.seller_id IS NULL;
    `,
  );
  await db.query(
    `
      UPDATE activities a
      SET seller_id = COALESCE(a.seller_id, c.owner_id, 'u-vendas')
      FROM customers c
      WHERE a.customer_id = c.id
        AND a.seller_id IS NULL;
    `,
  );

  const month = new Date().toISOString().slice(0, 7);
  await db.query(
    `
      INSERT INTO goals (month, revenue_target, sales_target, customers_target, visits_target)
      VALUES ($1, $2, $3, $4, $5)
      ON CONFLICT (month) DO UPDATE
        SET revenue_target = EXCLUDED.revenue_target,
            sales_target = EXCLUDED.sales_target,
            customers_target = EXCLUDED.customers_target,
            visits_target = EXCLUDED.visits_target;
    `,
    [month, 120000, 24, 12, 16],
  );

  const sellerGoals = [
    ["u-vendas", 50000, 10, 5, 7],
    ["u-vendas-2", 40000, 8, 4, 5],
    ["u-vendas-3", 30000, 6, 3, 4],
  ] as const;

  for (const [sellerId, revenue, salesTarget, customersTarget, visitsTarget] of sellerGoals) {
    await db.query(
      `
        INSERT INTO seller_goals (month, seller_id, revenue_target, sales_target, customers_target, visits_target)
        VALUES ($1, $2, $3, $4, $5, $6)
        ON CONFLICT (month, seller_id) DO UPDATE
          SET revenue_target = EXCLUDED.revenue_target,
              sales_target = EXCLUDED.sales_target,
              customers_target = EXCLUDED.customers_target,
              visits_target = EXCLUDED.visits_target;
      `,
      [month, sellerId, revenue, salesTarget, customersTarget, visitsTarget],
    );
  }
};

const run = async () => {
  try {
    await seedDatabase(pool, { reset: false });
    console.log("Seed concluido.");
    process.exit(0);
  } catch (error) {
    console.error("Erro ao seed:", error);
    process.exit(1);
  } finally {
    await pool.end();
  }
};

if (process.argv[1] && process.argv[1].endsWith("seed.ts")) {
  run();
}
