export type Role = "admin" | "seller";

export type Seller = {
  id: string;
  name: string;
  email: string;
  role: Role;
  nickname?: string;
  avatarUrl?: string;
};

export type Customer = {
  id: string;
  name: string;
  email: string;
  phone: string;
  createdAt: string;
  ownerId?: string;
};

export type SaleStatus = "Em andamento" | "Fechada" | "Perdida";

export type PipelineStage = {
  id: string;
  name: string;
  position: number;
  probability: number;
  isWon: boolean;
  isLost: boolean;
  active: boolean;
};

export type Sale = {
  id: string;
  customerId: string;
  sellerId?: string;
  amount: number;
  status: SaleStatus;
  date: string;
  stageId?: string;
  stageName?: string;
  stagePosition?: number;
  probability?: number;
  expectedCloseDate?: string;
  items?: string[];
};

export type Activity = {
  id: string;
  customerId: string;
  sellerId?: string;
  type: string;
  date: string;
  notes?: string;
};

export type Goals = {
  month: string;
  sellerId?: string;
  revenueTarget: number;
  salesTarget: number;
  customersTarget: number;
  visitsTarget: number;
};

export type ProposalStatus = "Rascunho" | "Enviada" | "Aprovada" | "Recusada";

export type ProposalItem = {
  name: string;
  quantity: number;
  unitPrice: number;
};

export type Proposal = {
  id: string;
  customerId: string;
  sellerId?: string;
  title: string;
  status: ProposalStatus;
  validUntil?: string;
  discount: number;
  margin: number;
  subtotal: number;
  total: number;
  notes?: string;
  items: ProposalItem[];
  createdAt: string;
  updatedAt: string;
};

export type CustomerNote = {
  id: string;
  customerId: string;
  sellerId?: string;
  note: string;
  createdAt: string;
};

export type CustomerTimelineEventType =
  | "customer_created"
  | "sale"
  | "activity"
  | "proposal"
  | "note";

export type CustomerTimelineEvent = {
  id: string;
  customerId: string;
  type: CustomerTimelineEventType;
  date: string;
  title: string;
  description?: string;
  amount?: number;
  status?: string;
  metadata?: Record<string, unknown>;
};
