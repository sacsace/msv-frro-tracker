"use client";

import { useSyncExternalStore, type ReactNode } from "react";

const subscribe = () => () => {};

export function MailFormBoundary({ children }: { children: ReactNode }) {
  // Browser autofill extensions can insert nodes next to server-rendered mail fields.
  const hydrated = useSyncExternalStore(subscribe, () => true, () => false);
  return hydrated ? children : null;
}
