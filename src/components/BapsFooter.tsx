import Image from "next/image";

/**
 * Small BAPS footer, shown at the end of page content (never fixed).
 * Phones: three circles in a row with the names underneath.
 * Desktop: names beside the outer circles, like the supplied artwork, but much smaller.
 */
export function BapsFooter() {
  const circle = "h-10 w-10 shrink-0 rounded-full sm:h-14 sm:w-14";
  return (
    <footer className="mx-auto mt-12 w-full max-w-3xl px-4 pt-6 pb-4 text-center text-muted">
      <div className="flex items-center justify-center gap-3 sm:gap-4">
        <p className="hidden w-48 text-right text-sm leading-snug font-medium text-text sm:block">
          Brahmaswarup
          <br />
          Pramukh Swami Maharaj
        </p>
        <Image src="/brand/pramukh-swami-maharaj.webp" alt="Pramukh Swami Maharaj" width={160} height={160} className={circle} />
        <Image src="/brand/baps-logo.webp" alt="BAPS" width={160} height={160} className={circle} />
        <Image src="/brand/mahant-swami-maharaj.webp" alt="Mahant Swami Maharaj" width={160} height={160} className={circle} />
        <p className="hidden w-48 text-left text-sm leading-snug font-medium text-text sm:block">
          Pragat Brahmaswarup
          <br />
          Mahant Swami Maharaj
        </p>
      </div>
      <div className="mx-auto mt-3 grid max-w-xs grid-cols-2 gap-6 text-xs leading-snug sm:hidden">
        <p>
          Brahmaswarup
          <br />
          Pramukh Swami Maharaj
        </p>
        <p>
          Pragat Brahmaswarup
          <br />
          Mahant Swami Maharaj
        </p>
      </div>
      <p className="mt-3 text-xs sm:text-sm">
        BAPS Swaminarayan Sanstha<sup>®</sup> <span className="mx-1">|</span>{" "}
        <a href="https://www.baps.org" target="_blank" rel="noopener noreferrer" className="underline-offset-2 hover:underline">
          www.BAPS.org
        </a>
      </p>
    </footer>
  );
}
