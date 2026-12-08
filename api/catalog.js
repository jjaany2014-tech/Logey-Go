const ROOT = 'https://v3-cinemeta.strem.io';
const TYPES = new Set(['movie', 'series']);
const json = (res, status, data) => { res.statusCode = status; res.setHeader('Content-Type', 'application/json; charset=utf-8'); res.setHeader('Cache-Control', 'public, max-age=120, s-maxage=600, stale-while-revalidate=3600'); res.end(JSON.stringify(data)); };

export default async function handler(req, res) {
  if (req.method !== 'GET') return json(res, 405, { error: 'Method not allowed' });
  const type = String(req.query?.type || 'movie').toLowerCase();
  const query = String(req.query?.search || '').trim().slice(0, 100);
  if (type !== 'all' && !TYPES.has(type)) return json(res, 400, { error: 'Unsupported catalog type' });
  if (query && query.length < 2) return json(res, 200, { metas: [] });
  const kinds = type === 'all' ? ['movie', 'series'] : [type];
  try {
    const results = await Promise.all(kinds.map(async kind => {
      const route = query ? `/catalog/${kind}/top/search=${encodeURIComponent(query)}.json` : `/catalog/${kind}/top.json`;
      const response = await fetch(`${ROOT}${route}`, { headers: { Accept: 'application/json' }, signal: AbortSignal.timeout(12000) });
      if (!response.ok) throw new Error(`Metadata provider returned ${response.status}`);
      const body = await response.json();
      return (body.metas || []).map(meta => ({ ...meta, type: kind }));
    }));
    const metas = results.flat().filter(x => x.id && x.name && x.poster);
    const unique = [...new Map(metas.map(x => [x.id, x])).values()];
    return json(res, 200, { metas: unique });
  } catch (error) {
    console.error('Cinemeta catalog error:', error);
    return json(res, 502, { error: 'The movie metadata provider is temporarily unavailable.' });
  }
}
