/** "Jai Swaminarayan Dhruvbhai" in the same display face as the SAMP CUP wordmark. */
export function Greeting({ text }: { text: string }) {
  return (
    <h2 className="wordmark text-balance text-center text-[22px] leading-tight sm:text-[26px]">{text}</h2>
  );
}
