import type {
  Activity,
  Customer,
  CustomerNote,
  CustomerTimelineEvent,
  Goals,
  PipelineStage,
  Proposal,
  ProposalItem,
  Sale,
  Seller,
} from "../types.js";

const asNumber = (value: unknown) =>
  typeof value === "number" ? value : Number(value ?? 0);

const asArray = (value: unknown) => {
  if (Array.isArray(value)) return value.filter((x): x is string => typeof x === "string");
  return [] as string[];
};

const asBoolean = (value: unknown) => value === true || value === "true" || value === 1;

const asRecord = (value: unknown): Record<string, unknown> =>
  value && typeof value === "object" && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : {};

const asProposalItems = (value: unknown): ProposalItem[] => {
  if (!Array.isArray(value)) return [];
  return value
    .map((item) => asRecord(item))
    .map((item) => ({
      name: String(item.name ?? ""),
      quantity: asNumber(item.quantity),
      unitPrice: asNumber(item.unitPrice),
    }))
    .filter((item) => item.name.trim().length > 0 && item.quantity > 0);
};

export const mapUser = (row: Record<string, unknown>): Seller => ({
  id: String(row.id),
  name: String(row.name),
  email: String(row.email),
  role: row.role === "admin" ? "admin" : "seller",
  nickname: row.nickname ? String(row.nickname) : undefined,
  avatarUrl: row.avatar_url ? String(row.avatar_url) : undefined,
});

export const mapCustomer = (row: Record<string, unknown>): Customer => ({
  id: String(row.id),
  name: String(row.name),
  email: String(row.email),
  phone: String(row.phone),
  createdAt: new Date(String(row.created_at)).toISOString(),
  ownerId: row.owner_id ? String(row.owner_id) : undefined,
});

export const mapSale = (row: Record<string, unknown>): Sale => {
  const items = asArray(row.items);
  return {
    id: String(row.id),
    customerId: String(row.customer_id),
    sellerId: row.seller_id ? String(row.seller_id) : undefined,
    amount: asNumber(row.amount),
    status: String(row.status) as Sale["status"],
    date: new Date(String(row.date)).toISOString(),
    stageId: row.stage_id ? String(row.stage_id) : undefined,
    stageName: row.stage_name ? String(row.stage_name) : undefined,
    stagePosition: row.stage_position !== undefined ? asNumber(row.stage_position) : undefined,
    probability: row.probability !== undefined ? asNumber(row.probability) : undefined,
    expectedCloseDate: row.expected_close_date
      ? new Date(String(row.expected_close_date)).toISOString()
      : undefined,
    items: items.length > 0 ? items : undefined,
  };
};

export const mapActivity = (row: Record<string, unknown>): Activity => ({
  id: String(row.id),
  customerId: String(row.customer_id),
  sellerId: row.seller_id ? String(row.seller_id) : undefined,
  type: String(row.type),
  date: new Date(String(row.date)).toISOString(),
  notes: row.notes ? String(row.notes) : undefined,
});

export const mapGoals = (row: Record<string, unknown>): Goals => ({
  month: String(row.month),
  sellerId: row.seller_id ? String(row.seller_id) : undefined,
  revenueTarget: asNumber(row.revenue_target),
  salesTarget: asNumber(row.sales_target),
  customersTarget: asNumber(row.customers_target),
  visitsTarget: asNumber(row.visits_target),
});

export const mapPipelineStage = (row: Record<string, unknown>): PipelineStage => ({
  id: String(row.id),
  name: String(row.name),
  position: asNumber(row.position),
  probability: asNumber(row.probability),
  isWon: asBoolean(row.is_won),
  isLost: asBoolean(row.is_lost),
  active: row.active === undefined ? true : asBoolean(row.active),
});

export const mapProposal = (row: Record<string, unknown>): Proposal => ({
  id: String(row.id),
  customerId: String(row.customer_id),
  sellerId: row.seller_id ? String(row.seller_id) : undefined,
  title: String(row.title),
  status: String(row.status) as Proposal["status"],
  validUntil: row.valid_until ? new Date(String(row.valid_until)).toISOString() : undefined,
  discount: asNumber(row.discount),
  margin: asNumber(row.margin),
  subtotal: asNumber(row.subtotal),
  total: asNumber(row.total),
  notes: row.notes ? String(row.notes) : undefined,
  items: asProposalItems(row.items),
  createdAt: new Date(String(row.created_at)).toISOString(),
  updatedAt: new Date(String(row.updated_at)).toISOString(),
});

export const mapCustomerNote = (row: Record<string, unknown>): CustomerNote => ({
  id: String(row.id),
  customerId: String(row.customer_id),
  sellerId: row.seller_id ? String(row.seller_id) : undefined,
  note: String(row.note),
  createdAt: new Date(String(row.created_at)).toISOString(),
});

export const mapTimelineEvent = (
  row: Record<string, unknown>,
): CustomerTimelineEvent => ({
  id: String(row.id),
  customerId: String(row.customer_id),
  type: String(row.type) as CustomerTimelineEvent["type"],
  date: new Date(String(row.date)).toISOString(),
  title: String(row.title),
  description: row.description ? String(row.description) : undefined,
  amount: row.amount !== undefined && row.amount !== null ? asNumber(row.amount) : undefined,
  status: row.status ? String(row.status) : undefined,
  metadata:
    row.metadata && typeof row.metadata === "object"
      ? (row.metadata as Record<string, unknown>)
      : undefined,
});
