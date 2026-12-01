import { TvBoard } from "@/components/tv/TvBoard";

export const metadata = { title: "Live scores · NE Samp Cup" };

/**
 * Venue TV scoreboard. Lives outside the (app) group so there's no header,
 * nav or footer. Signed in members only (the proxy sends everyone else to sign in).
 */
export default function TvPage() {
  return <TvBoard />;
}
