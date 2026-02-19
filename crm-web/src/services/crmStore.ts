import { apiRequest } from "./http";

export type Role = "admin" | "seller";

export type Seller = {
  id: string;
  name: string;
  email: string;
  role?: Role;
  nickname?: string;
  avatarUrl?: string;
};

export type Customer = {
  id: string;
  name: string;
  email: string;
  phone: string;
  createdAt?: string;
  ownerId?: string;
};

export type SaleStatus = "Em andamento" | "Fechada" | "Perdida";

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

export type PipelineStage = {
  id: string;
  name: string;
  position: number;
  probability: number;
  isWon: boolean;
  isLost: boolean;
  active: boolean;
};

export type PipelineStageInput = {
  name: string;
  probability: number;
  position?: number;
  isWon?: boolean;
  isLost?: boolean;
  active?: boolean;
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

export type Goals = {
  month: string;
  sellerId?: string;
  revenueTarget: number;
  salesTarget: number;
  customersTarget: number;
  visitsTarget: number;
};

export const getCustomers = () => apiRequest<Customer[]>("/api/customers");

export const addCustomer = (customer: Omit<Customer, "id">) =>
  apiRequest<Customer>("/api/customers", {
    method: "POST",
    body: customer,
  });

export const updateCustomer = (
  id: string,
  updates: Partial<Omit<Customer, "id">>,
) =>
  apiRequest<Customer>(`/api/customers/${id}`, {
    method: "PUT",
    body: updates,
  });

export const deleteCustomer = (id: string) =>
  apiRequest<void>(`/api/customers/${id}`, { method: "DELETE" });

export const getCustomerById = (id: string) =>
  apiRequest<Customer>(`/api/customers/${id}`);

export const getSales = () => apiRequest<Sale[]>("/api/sales");

export const addSale = (sale: Omit<Sale, "id">) =>
  apiRequest<Sale>("/api/sales", {
    method: "POST",
    body: sale,
  });

export const updateSale = (
  id: string,
  updates: Partial<Omit<Sale, "id">>,
) =>
  apiRequest<Sale>(`/api/sales/${id}`, {
    method: "PUT",
    body: updates,
  });

export const deleteSale = (id: string) =>
  apiRequest<void>(`/api/sales/${id}`, { method: "DELETE" });

export const getPipelineStages = () =>
  apiRequest<PipelineStage[]>("/api/pipeline/stages");

export const addPipelineStage = (payload: PipelineStageInput) =>
  apiRequest<PipelineStage>("/api/pipeline/stages", {
    method: "POST",
    body: payload,
  });

export const updatePipelineStage = (
  id: string,
  payload: Partial<PipelineStageInput>,
) =>
  apiRequest<PipelineStage>(`/api/pipeline/stages/${id}`, {
    method: "PUT",
    body: payload,
  });

export const reorderPipelineStages = (stageIds: string[]) =>
  apiRequest<PipelineStage[]>("/api/pipeline/stages/order", {
    method: "PUT",
    body: { stageIds },
  });

export const deletePipelineStage = (id: string) =>
  apiRequest<void>(`/api/pipeline/stages/${id}`, { method: "DELETE" });

export const getActivities = () => apiRequest<Activity[]>("/api/activities");

export const addActivity = (activity: Omit<Activity, "id">) =>
  apiRequest<Activity>("/api/activities", {
    method: "POST",
    body: activity,
  });

export const updateActivity = (
  id: string,
  updates: Partial<Omit<Activity, "id">>,
) =>
  apiRequest<Activity>(`/api/activities/${id}`, {
    method: "PUT",
    body: updates,
  });

export const deleteActivity = (id: string) =>
  apiRequest<void>(`/api/activities/${id}`, { method: "DELETE" });

export const getProposals = () => apiRequest<Proposal[]>("/api/proposals");

export const addProposal = (
  proposal: Omit<Proposal, "id" | "subtotal" | "total" | "createdAt" | "updatedAt">,
) =>
  apiRequest<Proposal>("/api/proposals", {
    method: "POST",
    body: proposal,
  });

export const updateProposal = (
  id: string,
  updates: Partial<
    Omit<Proposal, "id" | "subtotal" | "total" | "createdAt" | "updatedAt">
  >,
) =>
  apiRequest<Proposal>(`/api/proposals/${id}`, {
    method: "PUT",
    body: updates,
  });

export const deleteProposal = (id: string) =>
  apiRequest<void>(`/api/proposals/${id}`, { method: "DELETE" });

export const getCustomerTimeline = (customerId: string) =>
  apiRequest<CustomerTimelineEvent[]>(`/api/customers/${customerId}/timeline`);

export const getCustomerNotes = (customerId: string) =>
  apiRequest<CustomerNote[]>(`/api/customers/${customerId}/notes`);

export const addCustomerNote = (customerId: string, note: string) =>
  apiRequest<CustomerNote>(`/api/customers/${customerId}/notes`, {
    method: "POST",
    body: { note },
  });

export const deleteCustomerNote = (customerId: string, noteId: string) =>
  apiRequest<void>(`/api/customers/${customerId}/notes/${noteId}`, {
    method: "DELETE",
  });

export const getGoals = (month: string, sellerId?: string) =>
  apiRequest<Goals>(
    sellerId
      ? `/api/goals/${month}?sellerId=${encodeURIComponent(sellerId)}`
      : `/api/goals/${month}`,
  );

export const getSellerGoals = (month: string) =>
  apiRequest<Goals[]>(`/api/goals/${month}/sellers`);

export const getSellers = () => apiRequest<Seller[]>("/api/users/sellers");

export const getMyProfile = () => apiRequest<Seller>("/api/users/me");

export const updateMyProfile = (payload: {
  nickname?: string | null;
  avatarUrl?: string | null;
}) =>
  apiRequest<Seller>("/api/users/me", {
    method: "PUT",
    body: payload,
  });

export const setGoals = (goal: Goals) =>
  apiRequest<Goals>(
    goal.sellerId
      ? `/api/goals/${goal.month}?sellerId=${encodeURIComponent(goal.sellerId)}`
      : `/api/goals/${goal.month}`,
    {
    method: "PUT",
    body: {
      sellerId: goal.sellerId,
      revenueTarget: goal.revenueTarget,
      salesTarget: goal.salesTarget,
      customersTarget: goal.customersTarget,
      visitsTarget: goal.visitsTarget,
    },
    },
  );

export const resetData = () =>
  apiRequest<{ ok: boolean }>("/api/admin/reset", { method: "POST" });

export const sendDailyEmailNotifications = () =>
  apiRequest<{
    ok: boolean;
    sentSellerEmails: number;
    sentAdminDigest: boolean;
    sellerSummaries: Array<{
      sellerId: string;
      sellerName: string;
      to: string;
      inactiveCustomers: number;
      overdueFollowups: number;
      stalePipeline: number;
      tasksToday: number;
    }>;
  }>("/api/notifications/email/daily", { method: "POST" });
