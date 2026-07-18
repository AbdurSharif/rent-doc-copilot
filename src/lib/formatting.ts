export const usd = (n: number) =>
  n.toLocaleString("en-US", { style: "currency", currency: "USD", maximumFractionDigits: 0 });
export const usd2 = (n: number) =>
  n.toLocaleString("en-US", { style: "currency", currency: "USD" });
