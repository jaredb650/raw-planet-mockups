import { AsyncLocalStorage } from "node:async_hooks";
import { defaultBusinessContent, type BusinessContent } from "@/lib/site-content";

const businessStore = new AsyncLocalStorage<BusinessContent>();

export function withEmailBusiness<T>(business: BusinessContent | undefined, fn: () => T): T {
  return business ? businessStore.run(business, fn) : fn();
}

export function useEmailBusiness(): BusinessContent {
  return businessStore.getStore() ?? defaultBusinessContent();
}
