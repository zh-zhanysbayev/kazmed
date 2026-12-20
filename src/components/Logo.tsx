export function Logo({ className }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 32 32"
      className={className}
      role="img"
      aria-label="KazMed"
      xmlns="http://www.w3.org/2000/svg"
    >
      <rect width="32" height="32" rx="9" className="fill-primary" />
      <path
        d="M13.5 7h5v6.5H25v5h-6.5V25h-5v-6.5H7v-5h6.5z"
        className="fill-primary-foreground"
      />
    </svg>
  );
}
