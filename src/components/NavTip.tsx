import { useState, type ReactNode } from "react";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";

/**
 * Всплывающая подсказка справа от пункта узкой полосы. Когда панель раскрыта (show=false),
 * подпись видна в самом пункте и подсказка не нужна.
 */
export function NavTip({ label, show, children }: { label: string; show: boolean; children: ReactNode }) {
  const [open, setOpen] = useState(false);
  // Пока подписи видны в самих пунктах, состояние подсказки не копится: Radix в управляемом режиме
  // не сообщает о закрытии, когда open уже false, и после открепления все подсказки показались бы разом
  if (!show && open) setOpen(false);
  return (
    <Tooltip open={open && show} onOpenChange={setOpen}>
      <TooltipTrigger asChild>{children}</TooltipTrigger>
      <TooltipContent side="right">{label}</TooltipContent>
    </Tooltip>
  );
}
