import type { SVGProps } from "react";

/**
 * Простые собственные значки брендов (в lucide-react 1.x брендовых иконок нет).
 * Оформление то же, что у lucide: сетка 24 px, штрих 2, круглые окончания.
 */
function base(props: SVGProps<SVGSVGElement>) {
  return {
    xmlns: "http://www.w3.org/2000/svg",
    viewBox: "0 0 24 24",
    width: 24,
    height: 24,
    fill: "none",
    stroke: "currentColor",
    strokeWidth: 2,
    strokeLinecap: "round" as const,
    strokeLinejoin: "round" as const,
    "aria-hidden": true,
    focusable: false,
    ...props,
  };
}

/** GitHub: голова кота с ушами (упрощённый значок). */
export function GithubIcon(props: SVGProps<SVGSVGElement>) {
  return (
    <svg {...base(props)}>
      <path d="M6.2 10.2 5 4.6l4.2 1.7a9 9 0 0 1 5.6 0L19 4.6l-1.2 5.6a6.2 6.2 0 0 1 .5 2.4c0 4-2.6 6.4-6.3 6.4s-6.3-2.4-6.3-6.4a6.2 6.2 0 0 1 .5-2.4Z" />
      <path d="M9.5 19v2.2M14.5 19v2.2" />
    </svg>
  );
}

/** Telegram: бумажный самолётик. */
export function TelegramIcon(props: SVGProps<SVGSVGElement>) {
  return (
    <svg {...base(props)}>
      <path d="M21 3.5 3 10.8l5.6 2.2L10.8 20l3.2-3.7 4.4 3.4L21 3.5Z" />
      <path d="m8.6 13 12.4-9.5" />
    </svg>
  );
}

/** WhatsApp: выноска с трубкой. */
export function WhatsappIcon(props: SVGProps<SVGSVGElement>) {
  return (
    <svg {...base(props)}>
      <path d="M3.5 20.5 5 16A8.5 8.5 0 1 1 8.3 19L3.5 20.5Z" />
      <path d="M9.2 8.6c-.3.8-.2 1.7.5 2.9 1 1.7 2.2 2.6 3.600 3 .7.2 1.3-.1 1.600-.7l.2-.6-1.900-.9-.8.8c-.9-.4-1.700-1.200-2.100-2.100l.8-.8-.9-1.900-.6.1c-.2.1-.3.100-.4.2Z" />
    </svg>
  );
}
