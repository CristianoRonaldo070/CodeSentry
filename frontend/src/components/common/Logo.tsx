interface LogoProps {
  size?: number;
  showText?: boolean;
  subtitle?: string;
}

export function CodeSentryLogo({
  size = 28,
  showText = true,
  subtitle,
}: LogoProps) {
  return (
    <div className="inline-flex items-center gap-2.5 select-none">
      <svg
        width={size}
        height={size}
        viewBox="0 0 36 36"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        aria-hidden="true"
        className="shrink-0"
      >
        {/* Outer shield */}
        <path
          d="M18 2.5L5.5 7.6V17.1C5.5 24.9 10.8 31.6 18 33.8C25.2 31.6 30.5 24.9 30.5 17.1V7.6L18 2.5Z"
          className="fill-navy-900 dark:fill-navy-800 stroke-blue-500/70"
          strokeWidth="1.6"
          strokeLinejoin="round"
        />
        {/* Inner shield edge */}
        <path
          d="M18 5.4L8.2 9.4V17C8.2 23.3 12.4 28.8 18 30.8C23.6 28.8 27.8 23.3 27.8 17V9.4L18 5.4Z"
          className="stroke-slate-400/25"
          strokeWidth="1"
          strokeLinejoin="round"
        />
        {/* Code brackets < / > */}
        <path
          d="M13.6 14.2L10.3 17.5L13.6 20.8"
          stroke="#60A5FA"
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <path
          d="M22.4 14.2L25.7 17.5L22.4 20.8"
          stroke="#60A5FA"
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <path
          d="M19.3 13L16.7 22"
          stroke="#E2E8F0"
          strokeWidth="1.8"
          strokeLinecap="round"
        />
      </svg>
      {showText && (
        <div className="leading-tight">
          <div className="text-sm font-semibold tracking-tight text-slate-900 dark:text-slate-100">
            CodeSentry
          </div>
          {subtitle && (
            <div className="text-[11px] text-slate-500 dark:text-slate-400">
              {subtitle}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
