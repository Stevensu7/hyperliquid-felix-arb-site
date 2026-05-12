async function fetchJson(url, body) {
  const res = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return await res.json();
}

function annualizedFundingPct(funding) {
  return funding * 3 * 365 * 100;
}

async function loadLiveRows() {
  const api = 'https://api.hyperliquid.xyz/info';
  const [spotMeta, perpDexs] = await Promise.all([
    fetchJson(api, { type: 'spotMeta' }),
    fetchJson(api, { type: 'perpDexs' }),
  ]);

  const dexes = perpDexs.filter(Boolean).map(d => ({ name: d.name, fullName: d.fullName }));
  const spotNames = new Set(spotMeta.tokens.map(t => t.name));
  const dexData = await Promise.all(
    dexes.map(async (d) => {
      const result = await fetchJson(api, { type: 'metaAndAssetCtxs', dex: d.name });
      return { dex: d.name, fullName: d.fullName, result };
    })
  );

  const rows = [];
  for (const dexItem of dexData) {
    const [meta, ctxs] = dexItem.result;
    for (let i = 0; i < meta.universe.length; i++) {
      const u = meta.universe[i];
      const ctx = ctxs[i];
      const base = u.name.includes(':') ? u.name.split(':', 2)[1] : u.name;
      if (!spotNames.has(base)) continue;

      const funding = Number(ctx.funding || 0);
      const markPx = Number(ctx.markPx || 0);
      const oraclePx = Number(ctx.oraclePx || 0);
      const basisPct = oraclePx ? ((markPx / oraclePx) - 1) * 100 : null;
      const premiumPct = ctx.premium == null ? null : Number(ctx.premium) * 100;

      rows.push({
        dex: dexItem.dex,
        dexLabel: dexItem.fullName || dexItem.dex,
        symbol: base,
        spotSymbol: base,
        perpSymbol: u.name,
        maxLeverage: u.maxLeverage,
        openInterest: Number(ctx.openInterest || 0),
        dayVolume: Number(ctx.dayNtlVlm || 0),
        fundingPer8hPct: funding * 100,
        annualizedFundingPct: annualizedFundingPct(funding),
        markPx,
        oraclePx,
        basisPct,
        premiumPct,
      });
    }
  }

  rows.sort((a, b) => (b.annualizedFundingPct - a.annualizedFundingPct) || (b.dayVolume - a.dayVolume));
  return {
    generatedAt: new Date().toISOString(),
    dexes: dexes.map(d => d.name),
    rows,
  };
}

window.loadLiveRows = loadLiveRows;
