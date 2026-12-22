/** Two rings: mine is solid, the agent's is dashed. */
export function BrandMark() {
  return (
    <svg viewBox="0 0 38 26" aria-hidden className="h-6.5 w-9.5 shrink-0">
      <circle cx="25" cy="13" r="11" fill="none" strokeWidth="3" strokeDasharray="5 3.64" className="stroke-agent" />
      <circle cx="13" cy="13" r="10.75" fill="none" strokeWidth="3" className="stroke-foreground" />
    </svg>
  );
}
