import { useQuery } from "@tanstack/react-query";
import { api, type ApiResponse } from "./api";
import { formatValue } from "../../server/src/engine";


export type PurchaseUnitKind = ApiResponse<typeof api, "getPurchaseUnit">["unit"];
export type PurchaseUnitSetting = ApiResponse<typeof api, "getPurchaseUnit">;

export const DEFAULT_PURCHASE_UNIT: PurchaseUnitSetting = {
  unit: "lot",
  lotSize: 100,
};

export function usePurchaseUnit(): PurchaseUnitSetting {
  const q = useQuery({
    queryKey: ["purchaseUnit"],
    queryFn: async () => await api.getPurchaseUnit({}),
  });
  return q.data ?? DEFAULT_PURCHASE_UNIT;
}


export function isLotUnit(setting: PurchaseUnitSetting): boolean {
  return setting.unit === "lot";
}


export function unitWord(setting: PurchaseUnitSetting): string {
  return setting.unit === "lot" ? "lot" : "shares";
}


export function qtyInUnitValue(
  shares: number | null | undefined,
  setting: PurchaseUnitSetting,
): number | null {
  if (shares === null || shares === undefined || Number.isNaN(shares)) return null;
  return setting.unit === "lot" ? shares / setting.lotSize : shares;
}


export function fmtShares(n: number): string {
  return formatValue(n);
}


export function fmtQtyInUnit(
  shares: number | null | undefined,
  setting: PurchaseUnitSetting,
): string {
  if (shares === null || shares === undefined || Number.isNaN(shares)) return "—";
  if (setting.unit === "lot") {
    return formatValue(shares / setting.lotSize);
  }
  return fmtShares(shares);
}


export function describeUnit(setting: PurchaseUnitSetting): string {
  const conv = `1 lot = ${setting.lotSize.toLocaleString("en-US")} shares`;
  return setting.unit === "lot" ? `Lot · ${conv}` : `Shares · ${conv}`;
}
