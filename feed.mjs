import { marketAge } from './market.mjs?v=20261219-15';

// Browseren læser kun sidens eget kursgrundlag. Kilderne opdateres af GitHub Actions.
export async function loadPublishedMarket(fetcher = fetch) {
  const response = await fetcher(`./data/marked.json?v=${Date.now()}`, {
    cache: 'no-store', credentials: 'omit', signal: AbortSignal.timeout(8000)
  });
  if (!response.ok) throw new Error('Kursgrundlaget kunne ikke indlæses.');
  const data = await response.json();
  if (!Array.isArray(data?.bonds) || !data.bonds.length || (data.loanProducts !== undefined && !Array.isArray(data.loanProducts))) throw new Error('Kursgrundlaget har forkert format.');
  return data;
}

export function publishedMarketState(data, now = new Date()) {
  const quotes = [...(data.bonds ?? []).filter(b => b.open !== false && Number.isFinite(b.calculationPrice) && b.calculationPrice > 0), ...(data.loanProducts ?? [])];
  const fresh = quotes.some(q => marketAge(q.quoteDate, now) >= 0 && marketAge(q.quoteDate, now) <= 3);
  return { fresh, retrievedAt: data.retrievedAt ?? null, lastSearchFailed: data.lastSearch?.success === false, retained: quotes.some(q => q.retained === true) };
}
