import { useState, type ReactNode } from "react";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";

/**
 * Всплывающая подсказка справа от пункта узкой полосы. Когда панель раскрыта (show=false),
 * подпись видна в самом пункте и подсказка не нужна.
 */
export function NavTip({ label, show, children }: { label: string; show: boolean; children: ReactNode }) {
  const [open, setOpen] = useState(false);
  return (
    <Tooltip open={open && show} onOpenChange={setOpen}>
      <TooltipTrigger asChild>{children}</TooltipTrigger>
      <TooltipContent side="right">{label}</TooltipContent>
    </Tooltip>
  );
}
