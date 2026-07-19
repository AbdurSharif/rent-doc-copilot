type BrandLogoProps = {
  className?: string;
};

export function BrandLogo({ className = "" }: BrandLogoProps) {
  return (
    <span
      className={`inline-flex items-center gap-2.5 ${className}`}
      role="img"
      aria-label="RealDoor, Application-Readiness Copilot"
    >
      <span className="grid h-9 w-9 shrink-0 place-items-center rounded-lg bg-primary">
        <svg
          viewBox="0 0 24 24"
          fill="none"
          xmlns="http://www.w3.org/2000/svg"
          className="h-7 w-7"
          aria-hidden="true"
          focusable="false"
        >
          <path
            d="M6 20 L6 11 A6 6 0 0 1 18 11 L18 20"
            stroke="#F5F1EA"
            strokeWidth="1.8"
            strokeLinecap="round"
          />
          <line
            x1="5"
            y1="20"
            x2="19"
            y2="20"
            stroke="#F5F1EA"
            strokeWidth="1.8"
            strokeLinecap="round"
          />
          <path d="M12.5 12 L12.5 20 L16 20 L16 13.2 Z" fill="#C9683F" />
        </svg>
      </span>
      <span>
        <span className="block font-serif text-lg font-semibold leading-none text-foreground">
          RealDoor
        </span>
        <span className="mt-1 block text-xs leading-none text-muted-foreground">
          Application-Readiness Copilot
        </span>
      </span>
    </span>
  );
}
