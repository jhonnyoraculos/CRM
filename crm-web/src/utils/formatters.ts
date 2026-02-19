export const formatCurrency = (value: number) =>
  value.toLocaleString("pt-BR", {
    style: "currency",
    currency: "BRL",
    maximumFractionDigits: 2,
  });

export const formatDate = (date: string) =>
  new Date(date).toLocaleDateString("pt-BR");
