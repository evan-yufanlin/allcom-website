"use client";

import { useState, useSyncExternalStore } from "react";

/** 填寫人姓名記在瀏覽器（負責人確認 10.6） */
const BY_KEY = "allcom-equipment-by";
export const readBy = () => {
  try {
    return localStorage.getItem(BY_KEY) ?? "";
  } catch {
    return "";
  }
};
export const writeBy = (v: string) => {
  try {
    localStorage.setItem(BY_KEY, v);
  } catch {}
};
const noSubscribe = () => () => {};

/** 填寫人：預設為瀏覽器記住之姓名，可修改 */
export function useFillerName(): [string, (v: string) => void] {
  const stored = useSyncExternalStore(noSubscribe, readBy, () => "");
  const [typed, setTyped] = useState<string | null>(null);
  return [typed ?? stored, setTyped];
}
