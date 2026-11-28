/* "PromptGalerix" with a handwritten "Ultra" after it. */
export function Wordmark({ tone = 'light', className = '' }: { tone?: 'light' | 'dark'; className?: string }) {
  return (
    <span className={`inline-flex items-baseline whitespace-nowrap ${className}`}>
      <span>Prompt<span className={tone === 'dark' ? 'text-white/50' : 'text-gray-400'}>Galerix</span></span>
      <span
        aria-label="Ultra"
        className="ml-0.5 -rotate-[6deg] inline-block font-['Caveat',cursive] font-bold text-[0.95em] leading-none tracking-normal bg-gradient-to-r from-cyan-400 via-sky-500 to-violet-500 bg-clip-text text-transparent -translate-y-[0.35em] select-none"
      >
        Ultra
      </span>
    </span>
  );
}
