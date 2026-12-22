import { Badge } from "@/components/ui/badge";
import { STATUS_LABEL } from "@/lib/staff-texts";

const VARIANT = { new: "default", in_progress: "secondary", done: "outline", rejected: "destructive" } as const;

/** Статус всегда словом (не только цветом): «Новый», «В работе», «Выполнен», «Отклонён» */
export function StatusBadge({ status }: { status: string }) {
  const variant = VARIANT[status as keyof typeof VARIANT] ?? "outline";
  return (
    <Badge variant={variant} className="h-6 px-2.5 text-sm">
      {STATUS_LABEL[status] ?? status}
    </Badge>
  );
}
