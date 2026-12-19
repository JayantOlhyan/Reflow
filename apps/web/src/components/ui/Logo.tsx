import React from "react";

interface LogoProps {
  size?: "sm" | "md" | "lg";
  showTagline?: boolean;
  className?: string;
}

export const Logo: React.FC<LogoProps> = ({
  size = "md",
  showTagline = false,
  className = "",
}) => {
  const boxSizes = {
    sm: "w-7 h-7 rounded-[6px]",
    md: "w-8 h-8 rounded-[8px]",
    lg: "w-11 h-11 rounded-[10px]",
  };

  const svgSizes = {
    sm: "w-4 h-4",
    md: "w-5 h-5",
    lg: "w-7 h-7",
  };

  const textSizes = {
    sm: "text-[15px]",
    md: "text-[17px]",
    lg: "text-[22px]",
  };

  return (
    <div className={`flex items-center gap-2.5 ${className}`}>
      <div
        className={`${boxSizes[size]} shrink-0 bg-paper-3 border border-rule-2 flex items-center justify-center`}
      >
        <svg
          viewBox="0 0 32 32"
          className={`${svgSizes[size]} text-ink`}
          fill="none"
          xmlns="http://www.w3.org/2000/svg"
          aria-hidden="true"
        >
          {/* Architectural R spine and upper loop */}
          <path
            d="M7 26V6H17.5C21.642 6 25 9.134 25 13C25 16.866 21.642 20 17.5 20H11.5V26H7ZM11.5 10.25V15.75H17.2C19.023 15.75 20.5 14.519 20.5 13C20.5 11.481 19.023 10.25 17.2 10.25H11.5Z"
            fill="currentColor"
          />
          {/* Outgoing Coral distribution branch */}
          <path
            d="M16.25 19.5H20.9L26 26H21.15L16.25 19.5Z"
            fill="var(--color-accent)"
          />
        </svg>
      </div>

      <div className="flex flex-col min-w-0">
        <span
          className={`font-sans font-semibold tracking-[-0.025em] text-ink ${textSizes[size]} leading-none`}
        >
          Reflow
        </span>
        {showTagline && (
          <span className="text-xs text-muted mt-1 leading-none">
            Create once, distribute everywhere
          </span>
        )}
      </div>
    </div>
  );
};
