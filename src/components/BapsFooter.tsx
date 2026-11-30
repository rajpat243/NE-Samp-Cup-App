import Image from "next/image";

/**
 * Small BAPS footer at the end of page content (never fixed).
 * One row at every width: name, three circles, name. Text scales down on phones
 * so nothing wraps onto extra lines.
 */
export function BapsFooter() {
  const circle = "h-8 w-8 shrink-0 rounded-full sm:h-12 sm:w-12";
  const name = "min-w-0 text-[9px] leading-tight font-medium text-muted sm:text-sm sm:leading-snug";
  return (
    <footer className="mx-auto w-full max-w-3xl px-3 pt-8 pb-3 text-center">
      <div className="flex items-center justify-center gap-2 sm:gap-4">
        <p className={`${name} flex-1 text-right sm:w-48 sm:flex-none`}>
          Brahmaswarup
          <br />
          Pramukh Swami Maharaj
        </p>
        <Image src="/brand/pramukh-swami-maharaj.webp" alt="Pramukh Swami Maharaj" width={160} height={160} className={circle} />
        <Image src="/brand/baps-logo.webp" alt="BAPS" width={160} height={160} className={circle} />
        <Image src="/brand/mahant-swami-maharaj.webp" alt="Mahant Swami Maharaj" width={160} height={160} className={circle} />
        <p className={`${name} flex-1 text-left sm:w-48 sm:flex-none`}>
          Pragat Brahmaswarup
          <br />
          Mahant Swami Maharaj
        </p>
      </div>
      <p className="mt-2 text-[10px] whitespace-nowrap text-muted sm:text-xs">
        BAPS Swaminarayan Sanstha<sup>®</sup> <span className="mx-1">|</span>{" "}
        <a href="https://www.baps.org" target="_blank" rel="noopener noreferrer" className="underline-offset-2 hover:underline">
          www.BAPS.org
        </a>
      </p>
    </footer>
  );
}
