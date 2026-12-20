import type { CSSProperties, ReactNode } from "react";
import { useInView } from "@/lib/motion";
import { cn } from "@/lib/utils";

/**
 * Появление снизу вверх при первом попадании в экран, один раз.
 * `index` задаёт небольшую задержку «по очереди» (до четырёх ступеней по 70 мс).
 * Работает только transform и opacity, поэтому сдвига вёрстки нет.
 */
export function Reveal({
  index = 0,
  className,
  children,
}: {
  index?: number;
  className?: string;
  children: ReactNode;
}) {
  const [ref, visible] = useInView<HTMLDivElement>();
  const style = { "--reveal-delay": `${(index % 4) * 70}ms` } as CSSProperties;
  return (
    <div ref={ref} data-visible={visible} style={style} className={cn("reveal", className)}>
      {children}
    </div>
  );
}
