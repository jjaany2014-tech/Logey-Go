const ROOT = 'https://v3-cinemeta.strem.io';
const ALLOWED = new Set(['movie', 'series']);
export default async function handler(req, res) {
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Cache-Control', 'public, max-age=300, s-maxage=1800, stale-while-revalidate=7200');
  if (req.method !== 'GET') { res.statusCode = 405; return res.end(JSON.stringify({ error: 'Method not allowed' })); }
  const type = String(req.query?.type || 'movie').toLowerCase();
  const id = String(req.query?.id || '');
  if (!ALLOWED.has(type) || !/^tt\d{5,12}$/.test(id)) { res.statusCode = 400; return res.end(JSON.stringify({ error: 'A valid title ID and type are required.' })); }
  try {
    const response = await fetch(`${ROOT}/meta/${type}/${encodeURIComponent(id)}.json`, { headers: { Accept: 'application/json' }, signal: AbortSignal.timeout(12000) });
    if (!response.ok) throw new Error(`Metadata provider returned ${response.status}`);
    const body = await response.json();
    if (!body.meta) { res.statusCode = 404; return res.end(JSON.stringify({ error: 'Title details were not found.' })); }
    res.statusCode = 200; return res.end(JSON.stringify(body));
  } catch (error) {
    console.error('Cinemeta details error:', error);
    res.statusCode = 502; return res.end(JSON.stringify({ error: 'Title details are temporarily unavailable.' }));
  }
}
