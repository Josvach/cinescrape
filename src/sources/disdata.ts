/**
 * DISdata, the ticketing system of many single-screen cinemas.
 *
 * The seating page carries a legend with the counts already added up:
 * "Volné (71) Rezervované (6) Prodané (38)". One plain GET, no login.
 */

import { fetchText } from "@/lib/http";

const BASE = "https://prodej.disdata.cz/akce3.aspx";

/**
 * Read the legend. The labels are matched by their icon, not their text: the
 * page is ISO-8859-2 and its diacritics do not survive being read as UTF-8.
 */
export function parseSeating(html: string): { sold: number; total: number } | null {
  const count = (icon: string) => {
    const m = html.match(new RegExp(`${icon}1\\.png"[^>]*>[^<(]*\\((\\d+)\\)`));
    return m ? Number(m[1]) : null;
  };
  const free = count("boxgray");
  const reserved = count("boxyellow");
  const sold = count("boxred");
  if (free === null || reserved === null || sold === null) return null;
  const total = free + reserved + sold;
  // A reserved seat cannot be bought, which is what the other chains report too.
  return total > 0 ? { sold: sold + reserved, total } : null;
}

export async function fetchSeating(id: string): Promise<{ sold: number; total: number }> {
  const html = await fetchText(`${BASE}?id=${encodeURIComponent(id)}`, {
    // Without a language the application answers with a 500.
    headers: { "accept-language": "cs" },
  });
  const seating = parseSeating(html);
  if (!seating) throw new Error(`DISdata ${id}: no seat counts on the page`);
  return seating;
}
