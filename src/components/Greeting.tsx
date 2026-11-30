const SALUTATION = "Jai Swaminarayan";

/**
 * JAI SWAMINARAYAN in the wordmark face, with the member's name on its own
 * line in orange underneath.
 */
export function Greeting({ text }: { text: string }) {
  const name = text.startsWith(SALUTATION) ? text.slice(SALUTATION.length).trim() : "";
  return (
    <h2 className="text-center leading-tight">
      <span className="wordmark block text-[22px] uppercase sm:text-[26px]">{SALUTATION}</span>
      {name && <span className="wordmark mt-0.5 block text-[26px] sm:text-[30px]" style={{ color: "var(--orange)" }}>{name}</span>}
    </h2>
  );
}
