type MarkProps = {
  size?: number;
  boxed?: boolean;
};

export function Mark({ size = 32, boxed = false }: MarkProps) {
  return (
    <svg className="mark" width={size} height={size} viewBox="0 0 32 32" fill="none" aria-hidden="true">
      {boxed ? <rect width="32" height="32" rx="7" fill="#0c0c0e" /> : null}
      <circle cx="16" cy="16" r="10.5" stroke="#e8e2d5" strokeWidth="1.25" />
      <path d="M11.2 8.8V23.2M11.2 8.8H20.6M11.2 23.2H20.6" stroke="#e8e2d5" strokeWidth="1.4" />
      <path d="M11.2 16H17.6" stroke="#8e2424" strokeWidth="1.4" />
    </svg>
  );
}
