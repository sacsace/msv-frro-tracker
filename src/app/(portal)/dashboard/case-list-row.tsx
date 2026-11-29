"use client";

import type { ReactNode } from "react";
import { useRouter } from "next/navigation";

export function CaseListRow({ href, children }: { href: string; children: ReactNode }) {
  const router = useRouter();

  return (
    <tr
      className="cursor-pointer hover:bg-canvas focus-within:bg-canvas"
      onClick={(event) => {
        const target = event.target;
        if (target instanceof Element && target.closest("a, button, input, select, textarea")) return;
        if (window.getSelection()?.isCollapsed === false) return;
        router.push(href);
      }}
    >
      {children}
    </tr>
  );
}
