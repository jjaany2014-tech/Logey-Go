import { useCallback, useEffect, useMemo, useRef, useState } from 'react';

const NAV = ['Home', 'Movies', 'TV Shows', 'Search', 'Favorites', 'Continue Watching', 'Settings'];
const CLOAKS = {
  'AKacastra': { title: 'AKacastra ✦', icon: '✦' },
  'Google Classroom': { title: 'Google Classroom', icon: 'https://www.gstatic.com/classroom/ic_product_classroom_32.png' },
  'ClassLink': { title: 'ClassLink', icon: 'https://www.classlink.com/favicon.ico' },
  'IXL': { title: 'IXL | Math, Language Arts, Science, Social Studies, and Spanish', icon: 'https://www.ixl.com/favicon.ico' },
  'XtraMath': { title: 'XtraMath', icon: 'https://www.xtramath.org/favicon.ico' },
};
const STORE = { fav: 'akacastra:favorites', watch: 'akacastra:watching', settings: 'akacastra:settings' };
const read = (key, fallback) => { try { return JSON.parse(localStorage.getItem(key)) ?? fallback; } catch { return fallback; } };
const safePoster = (url) => typeof url === 'string' && /^https:\/\//i.test(url) ? url : '';

function Icon({ name }) {
  const paths = { Home: '⌂', Movies: '▣', 'TV Shows': '▤', Search: '⌕', Favorites: '♥', 'Continue Watching': '▶', Settings: '⚙' };
  return <span aria-hidden="true">{paths[name] || '✦'}</span>;
}
function Poster({ item, onClick, compact = false }) {
  const [failed, setFailed] = useState(false);
  const src = safePoster(item.poster);
  return <button className={`poster-card ${compact ? 'compact' : ''}`} onClick={onClick} title={`Open ${item.name}`}>
    <div className="poster-art">{src && !failed ? <img src={src} alt={`${item.name} poster`} loading="lazy" onError={() => setFailed(true)} /> : <div className="poster-missing">Poster<br/>unavailable</div>}
      <span className="poster-open">✦ DETAILS</span>
      {item.imdbRating && <span className="rating-chip">★ {item.imdbRating}</span>}
    </div>
    <span className="poster-name">{item.name}</span><span className="poster-year">{item.year || '—'}</span>
  </button>;
}
function Empty({ children }) { return <div className="empty-state"><span className="empty-star">✧</span><p>{children}</p></div>; }

export default function App() {
  const [page, setPage] = useState('Home');
  const [catalog, setCatalog] = useState({ movie: [], series: [] });
  const [catalogBusy, setCatalogBusy] = useState(true);
  const [catalogError, setCatalogError] = useState('');
  const [query, setQuery] = useState('');
  const [results, setResults] = useState([]);
  const [searchBusy, setSearchBusy] = useState(false);
  const [searchError, setSearchError] = useState('');
  const [selected, setSelected] = useState(null);
  const [detail, setDetail] = useState(null);
  const [detailBusy, setDetailBusy] = useState(false);
  const [detailError, setDetailError] = useState('');
  const [favorites, setFavorites] = useState(() => read(STORE.fav, []));
  const [watching, setWatching] = useState(() => read(STORE.watch, []));
  const [settings, setSettings] = useState(() => ({ cloak: 'AKacastra', panicKey: 'Escape', accent: 'pink', sound: false, notifications: true, source: '', subtitles: '', ...read(STORE.settings, {}) }));
  const [showWelcome, setShowWelcome] = useState(() => settings.notifications && !sessionStorage.getItem('akacastra:welcome-seen'));
  const [playerOpen, setPlayerOpen] = useState(false);
  const [sourceInput, setSourceInput] = useState('');
  const [subtitleInput, setSubtitleInput] = useState('');
  const [playerItem, setPlayerItem] = useState(null);
  const [activeEpisode, setActiveEpisode] = useState(null);
  const [season, setSeason] = useState(1);
  const [toast, setToast] = useState('');
  const videoRef = useRef(null);
  const requestId = useRef(0);

  const persistSettings = useCallback((next) => { setSettings(next); localStorage.setItem(STORE.settings, JSON.stringify(next)); }, []);
  useEffect(() => { localStorage.setItem(STORE.fav, JSON.stringify(favorites)); }, [favorites]);
  useEffect(() => { localStorage.setItem(STORE.watch, JSON.stringify(watching)); }, [watching]);
  useEffect(() => {
    const cloak = CLOAKS[settings.cloak] || CLOAKS.AKacastra;
    document.title = cloak.title;
    let link = document.querySelector('link[rel="icon"]');
    if (!link) { link = document.createElement('link'); link.rel = 'icon'; document.head.appendChild(link); }
    link.href = cloak.icon.startsWith('http') ? cloak.icon : 'data:image/svg+xml,' + encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 40 40"><text y="32" font-size="32">${cloak.icon}</text></svg>`);
  }, [settings.cloak]);
  useEffect(() => { document.documentElement.dataset.accent = settings.accent; }, [settings.accent]);

  const loadCatalog = useCallback(async () => {
    setCatalogBusy(true); setCatalogError('');
    try {
      const [m, s] = await Promise.all(['movie', 'series'].map(async type => {
        const response = await fetch(`/api/catalog?type=${type}`);
        if (!response.ok) throw new Error(`Catalog service returned ${response.status}`);
        const data = await response.json();
        return [type, (data.metas || []).filter(x => x.name && x.poster)];
      }));
      setCatalog({ movie: m[1], series: s[1] });
    } catch (e) { setCatalogError(`We couldn't load the catalog right now. ${e.message}`); }
    finally { setCatalogBusy(false); }
  }, []);
  useEffect(() => { loadCatalog(); }, [loadCatalog]);

  useEffect(() => {
    const q = query.trim();
    if (q.length < 2) { setResults([]); setSearchBusy(false); setSearchError(''); return; }
    const id = ++requestId.current;
    setSearchBusy(true); setSearchError('');
    const timer = setTimeout(async () => {
      try {
        const response = await fetch(`/api/catalog?type=all&search=${encodeURIComponent(q)}`);
        if (!response.ok) throw new Error(`Search service returned ${response.status}`);
        const data = await response.json();
        if (id === requestId.current) setResults((data.metas || []).filter(x => x.name && x.poster));
      } catch (e) { if (id === requestId.current) setSearchError(e.message); }
      finally { if (id === requestId.current) setSearchBusy(false); }
    }, 250);
    return () => clearTimeout(timer);
  }, [query]);

  const openDetail = async item => {
    setSelected(item); setDetail(null); setDetailError(''); setDetailBusy(true); setPage('');
    try {
      const response = await fetch(`/api/meta?type=${item.type === 'series' ? 'series' : 'movie'}&id=${encodeURIComponent(item.imdb_id || item.id)}`);
      if (!response.ok) throw new Error(`Details service returned ${response.status}`);
      const body = await response.json();
      if (!body.meta) throw new Error('No details were returned for this title.');
      setDetail(body.meta);
    } catch (e) { setDetailError(e.message); }
    finally { setDetailBusy(false); }
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };
  const go = name => { setSelected(null); setDetail(null); setPlayerOpen(false); setPage(name); if (name === 'Search') setTimeout(() => document.getElementById('universal-search')?.focus(), 30); window.scrollTo({ top: 0, behavior: 'smooth' }); };
  const toggleFavorite = item => setFavorites(old => old.some(x => x.id === item.id) ? old.filter(x => x.id !== item.id) : [{ ...item }, ...old]);
  const closeWelcome = () => { setShowWelcome(false); sessionStorage.setItem('akacastra:welcome-seen', '1'); };
  const playSound = () => { if (!settings.sound) return; try { const ctx = new AudioContext(); const osc = ctx.createOscillator(); const gain = ctx.createGain(); osc.frequency.value = 660; gain.gain.value = .035; osc.connect(gain); gain.connect(ctx.destination); osc.start(); osc.stop(ctx.currentTime + .07); } catch {} };
  const notify = text => { setToast(text); playSound(); setTimeout(() => setToast(''), 2800); };
  const playItem = (item, episode = null) => { setPlayerItem(item); setActiveEpisode(episode); setSourceInput(settings.source || ''); setSubtitleInput(settings.subtitles || ''); setPlayerOpen(true); };
  const saveProgress = () => {
    const v = videoRef.current;
    if (!v || !playerItem || !Number.isFinite(v.duration) || v.duration <= 0) return;
    setWatching(old => {
      const entry = { ...playerItem, progress: v.currentTime, duration: v.duration, updatedAt: Date.now() };
      return [entry, ...old.filter(x => x.id !== playerItem.id)].filter(x => x.progress < x.duration - 15).slice(0, 40);
    });
  };
  useEffect(() => { const onKey = e => { if (settings.panicKey && e.key.toLowerCase() === settings.panicKey.toLowerCase()) { const destination = CLOAKS['Google Classroom']; window.location.replace('https://classroom.google.com/'); } }; window.addEventListener('keydown', onKey); return () => window.removeEventListener('keydown', onKey); }, [settings.panicKey]);

  const seriesVideos = detail?.videos || [];
  const seasons = [...new Set(seriesVideos.map(v => v.season).filter(n => Number.isFinite(n)))].sort((a,b) => a-b);
  const episodes = seriesVideos.filter(v => v.season === season).sort((a,b) => (a.number || 0) - (b.number || 0));
  const isFav = selected && favorites.some(x => x.id === selected.id);
  const related = useMemo(() => {
    if (!detail) return [];
    const source = detail.type === 'series' ? catalog.series : catalog.movie;
    return source.filter(x => x.id !== detail.id && x.poster && (detail.genres || []).some(g => (x.genres || []).includes(g))).slice(0, 8);
  }, [detail, catalog]);
  const latest = [...catalog.movie].sort((a,b) => String(b.year || '').localeCompare(String(a.year || ''))).slice(0, 12);
  const pageTitle = selected ? 'TITLE DETAILS' : page.toUpperCase();

  return <div className="app-shell">
    <header className="topbar">
      <button className="brand" onClick={() => go('Home')}><span className="brand-mark">A<span>✦</span></span><span className="brand-name">AKACASTRA</span><span className="brand-credit">made by thorrow kennedy kooper jerry jock and earlando</span></button>
      <nav className="desktop-nav" aria-label="Main navigation">{NAV.map(n => <button key={n} className={page === n ? 'active' : ''} onClick={() => go(n)}><Icon name={n}/><span>{n}</span></button>)}</nav>
      <button className="quick-search" onClick={() => go('Search')} aria-label="Search">⌕</button>
    </header>
    <nav className="mobile-nav" aria-label="Mobile navigation">{NAV.map(n => <button key={n} className={page === n ? 'active' : ''} onClick={() => go(n)}><Icon name={n}/><span>{n}</span></button>)}</nav>

    <main>
      {page === 'Home' && !selected && <>
        <section className="hero"><div className="hero-glow"/><div className="hero-copy"><span className="eyebrow">✦ YOUR NEXT FAVORITE IS OUT THERE ✦</span><h1>Big screen<br/><em>energy.</em></h1><p>Real movies. Real stories. A little extra sparkle.</p><div className="hero-actions"><button className="button primary" onClick={() => go('Movies')}>EXPLORE MOVIES <span>↗</span></button><button className="button secondary" onClick={() => go('Search')}>⌕ &nbsp; FIND A TITLE</button></div></div><div className="hero-sticker">✦<small>ROLL<br/>CREDITS</small></div></section>
        <Section title="POPULAR MOVIES" label="REAL TITLES · REAL POSTERS" action="SEE ALL" onAction={() => go('Movies')} loading={catalogBusy} error={catalogError} retry={loadCatalog} items={catalog.movie.slice(0, 12)} openDetail={openDetail}/>
        <Section title="ON THE SMALL SCREEN" label="SERIES YOU MIGHT LOVE" action="ALL SHOWS" onAction={() => go('TV Shows')} loading={catalogBusy} items={catalog.series.slice(0, 10)} openDetail={openDetail}/>
        <Section title="NEW TO THE CATALOG" label="SORTED BY RELEASE YEAR" action="BROWSE" onAction={() => go('Movies')} loading={catalogBusy} items={latest} openDetail={openDetail}/>
      </>}
      {page === 'Movies' && !selected && <><PageHeading eyebrow="THE MOVIE SHELF" title="Movies" desc="Discover real films from across the decades."/><Section title="POPULAR MOVIES" label="CINEMETA CATALOG" loading={catalogBusy} error={catalogError} retry={loadCatalog} items={catalog.movie} openDetail={openDetail} grid/></>}
      {page === 'TV Shows' && !selected && <><PageHeading eyebrow="BINGE-WORTHY STORIES" title="TV Shows" desc="Explore series and find your next episode."/><Section title="POPULAR SERIES" label="CINEMETA CATALOG" loading={catalogBusy} error={catalogError} retry={loadCatalog} items={catalog.series} openDetail={openDetail} grid/></>}
      {page === 'Search' && !selected && <><PageHeading eyebrow="MOVIES + SERIES" title="Search" desc="Search across titles, franchises, and sequels."/><div className="search-box"><span>⌕</span><input id="universal-search" value={query} onChange={e => setQuery(e.target.value)} placeholder="Try a title, franchise, or series…" autoComplete="off"/><kbd>LIVE SEARCH</kbd></div>{query.trim().length < 2 ? <Empty>Type at least 2 characters to find real titles.</Empty> : <><div className="result-caption">{searchBusy ? 'SEARCHING REAL CATALOG…' : `${results.length} RESULTS FOR “${query}”`}</div>{searchError && <ErrorBox message={searchError}/ >}{searchBusy && results.length === 0 ? <Loader/> : results.length ? <div className="poster-grid">{results.map(x => <Poster key={x.id} item={x} onClick={() => openDetail(x)}/>)}</div> : !searchBusy && !searchError ? <Empty>No matching titles found. Try another search.</Empty> : null}</>}</>}
      {page === 'Favorites' && !selected && <><PageHeading eyebrow="YOUR COLLECTION" title="Favorites" desc="Your saved picks, right here."/>{favorites.length ? <div className="poster-grid">{favorites.map(x => <Poster key={x.id} item={x} onClick={() => openDetail(x)}/>)}</div> : <Empty>No favorites yet. Open a title and tap the heart to save it.</Empty>}</>}
      {page === 'Continue Watching' && !selected && <><PageHeading eyebrow="PICK UP WHERE YOU LEFT OFF" title="Continue Watching" desc="Playback progress is saved on this device."/>{watching.length ? <div className="poster-grid">{watching.map(x => <Poster key={x.id} item={x} onClick={() => { openDetail(x); }}/>)}</div> : <Empty>Nothing in progress yet. Start a video from a title page to save progress.</Empty>}</>}
      {page === 'Settings' && !selected && <><PageHeading eyebrow="MAKE IT YOURS" title="Settings" desc="A few little switches for your AKacastra experience."/><div className="settings-grid">
        <div className="setting-card"><span className="setting-icon">▣</span><h3>Tab title cloak</h3><p>Choose the title and icon shown in your browser tab.</p><select value={settings.cloak} onChange={e => persistSettings({...settings, cloak:e.target.value})}>{Object.keys(CLOAKS).map(x => <option key={x}>{x}</option>)}</select></div>
        <div className="setting-card"><span className="setting-icon">⌨</span><h3>Panic key</h3><p>Press this key anytime to jump to Google Classroom.</p><select value={settings.panicKey} onChange={e => persistSettings({...settings, panicKey:e.target.value})}>{['Escape','F1','F2','F3','F4','F6','F7','F8','F9'].map(x => <option key={x}>{x}</option>)}</select></div>
        <div className="setting-card"><span className="setting-icon">🎨</span><h3>Accent color</h3><p>Change the glow across buttons and highlights.</p><select value={settings.accent} onChange={e => persistSettings({...settings, accent:e.target.value})}><option value="pink">Bubblegum pink</option><option value="purple">Electric purple</option><option value="cyan">Pixel cyan</option><option value="yellow">Star yellow</option></select></div>
        <div className="setting-card"><span className="setting-icon">♫</span><h3>Sound effects</h3><p>Play a tiny chime for in-app notifications.</p><label className="toggle"><input type="checkbox" checked={settings.sound} onChange={e => persistSettings({...settings,sound:e.target.checked})}/><span/>{settings.sound ? 'On' : 'Off'}</label></div>
        <div className="setting-card"><span className="setting-icon">✉</span><h3>Notifications</h3><p>Show the welcome pixel notification on this device.</p><label className="toggle"><input type="checkbox" checked={settings.notifications} onChange={e => { persistSettings({...settings,notifications:e.target.checked}); if(e.target.checked){sessionStorage.removeItem('akacastra:welcome-seen');setShowWelcome(true)}else setShowWelcome(false); }}/><span/>{settings.notifications ? 'On' : 'Off'}</label></div>
        <div className="setting-card"><span className="setting-icon">▶</span><h3>Player settings</h3><p>Optional direct media URL. Only play video you are authorized to access.</p><input className="setting-input" placeholder="Authorized video URL (optional)" value={settings.source} onChange={e => persistSettings({...settings,source:e.target.value})}/><input className="setting-input" placeholder="Subtitle .vtt URL (optional)" value={settings.subtitles} onChange={e => persistSettings({...settings,subtitles:e.target.value})}/><small>Supports browser-playable MP4 / WebM and HLS where your browser supports it.</small></div>
      </div><div className="link-dock"><h3>QUICK LINKS</h3><div>{[['Google Classroom','https://classroom.google.com/','▣'],['ClassLink','https://launchpad.classlink.com/','↗'],['IXL','https://www.ixl.com/','✦'],['XtraMath','https://www.xtramath.org/','＋'],['AKacastra','#','A']].map(([n,url,icon])=><a href={url} key={n} onClick={n==='AKacastra'?e=>{e.preventDefault();go('Home')}:undefined}><b>{icon}</b>{n}</a>)}</div></div></>}
      {selected && <section className="detail-page"><button className="back-link" onClick={() => go(page || 'Movies')}>← BACK TO {page || 'MOVIES'}</button>{detailBusy ? <Loader/> : detailError ? <ErrorBox message={detailError} action="Try again" onAction={() => openDetail(selected)}/> : detail && <>
        <div className="detail-backdrop" style={{backgroundImage: detail.background ? `linear-gradient(90deg,#09080e 5%,rgba(9,8,14,.8) 52%,rgba(9,8,14,.2)),linear-gradient(0deg,#09080e,transparent 65%),url("${detail.background}")` : undefined}}/>
        <div className="detail-content"><div className="detail-poster">{safePoster(detail.poster) && <img src={detail.poster} alt={`${detail.name} poster`}/>}</div><div className="detail-copy"><span className="eyebrow">{detail.type === 'series' ? 'SERIES SPOTLIGHT' : 'MOVIE SPOTLIGHT'}</span><h1>{detail.name}</h1><div className="detail-meta"><span>{detail.year || 'Year unknown'}</span>{detail.imdbRating && <span>★ {detail.imdbRating}</span>}{detail.runtime && <span>{detail.runtime}</span>}</div><div className="genre-list">{(detail.genres || []).map(x=><span key={x}>{x}</span>)}</div><p>{detail.description || 'No description is available for this title.'}</p><div className="detail-actions"><button className="button primary" onClick={() => playItem(detail)}>▶ &nbsp; WATCH</button><button className={`button secondary ${isFav?'favorited':''}`} onClick={()=>toggleFavorite(detail)}>{isFav?'♥ SAVED':'♡ ADD TO FAVORITES'}</button></div>
          {detail.type === 'series' && <div className="episode-picker"><h3>EPISODES</h3>{seasons.length > 0 ? <><select value={season} onChange={e=>setSeason(Number(e.target.value))}>{seasons.map(x=><option key={x} value={x}>Season {x}</option>)}</select><div className="episode-list">{episodes.map(ep=><button key={ep.id} onClick={()=>playItem(detail,ep)}>▶ &nbsp; {ep.number ? `${ep.number}. ` : ''}{ep.title || ep.name || 'Episode'} <span>{ep.released || ''}</span></button>)}</div></> : <p>Episode listings are not available in the catalog.</p>}</div>}
        </div></div>
        {related.length > 0 && <Section title="MORE LIKE THIS" label="BASED ON SHARED GENRES" items={related} openDetail={openDetail}/>}
      </>}</section>}
    </main>
    <footer><span className="footer-logo">AKACASTRA ✦</span><span>Real titles, from a real catalog. Video sources are never provided by this site.</span><button onClick={()=>go('Settings')}>SETTINGS</button></footer>

    {showWelcome && <div className="welcome-toast" role="status"><span>✦</span><p>lets make AKacastra movies the most knoun site ever</p><button aria-label="Dismiss notification" onClick={closeWelcome}>×</button></div>}
    {toast && <div className="mini-toast" role="status">✦ {toast}</div>}
    {playerOpen && <div className="modal-backdrop" role="dialog" aria-modal="true" aria-label="Video player"><div className="player-modal"><div className="player-head"><div><span className="eyebrow">AKACASTRA PLAYER</span><h2>{playerItem?.name}{activeEpisode ? ` · ${activeEpisode.title || activeEpisode.name || 'Episode'}` : ''}</h2></div><button className="close-button" onClick={()=>{saveProgress();setPlayerOpen(false)}} aria-label="Close player">×</button></div>
      {sourceInput && <div className="video-wrap"><video ref={videoRef} src={sourceInput} controls playsInline onTimeUpdate={saveProgress} onError={()=>notify('This video URL could not be played by your browser.')}><track kind="subtitles" srcLang="en" label="English" src={subtitleInput || undefined} default={!!subtitleInput}/></video></div>}
      {!sourceInput && <div className="no-source"><span>▶</span><h3>No video source connected</h3><p>AKacastra does not provide or verify movie streams. Add a direct video URL you are authorized to use, or set one in Player settings.</p><input className="setting-input" value={sourceInput} onChange={e=>setSourceInput(e.target.value)} placeholder="https://… (authorized MP4 / WebM URL)"/><button className="button primary" onClick={()=>{if(!/^https:\/\//i.test(sourceInput)){notify('Enter a secure HTTPS video URL.');return} persistSettings({...settings,source:sourceInput});}}>LOAD VIDEO</button></div>}
      {sourceInput && <div className="player-url"><label>Subtitle track (.vtt URL) <input className="setting-input" value={subtitleInput} onChange={e=>setSubtitleInput(e.target.value)} placeholder="Optional HTTPS subtitle URL"/></label><button className="button secondary" onClick={()=>{persistSettings({...settings,source:sourceInput,subtitles:subtitleInput});notify('Player preferences saved.')}}>SAVE PLAYER SETTINGS</button></div>}
      <p className="player-disclaimer">Use only media and subtitle URLs you own or are authorized to access. No unlicensed streaming sources are integrated.</p>
    </div></div>}
  </div>;
}

function PageHeading({eyebrow,title,desc}) { return <div className="page-heading"><span className="eyebrow">✦ {eyebrow} ✦</span><h1>{title}</h1><p>{desc}</p></div>; }
function Loader() { return <div className="loading"><span className="pixel-spinner"/>LOADING REAL TITLES…</div>; }
function ErrorBox({message,action,onAction}) { return <div className="error-box"><span>☹</span><p>{message}</p>{action && <button className="button secondary" onClick={onAction}>{action}</button>}</div>; }
function Section({title,label,action,onAction,loading,error,retry,items=[],openDetail,grid=false}) { return <section className="catalog-section"><div className="section-heading"><div><span className="eyebrow">{label}</span><h2>{title}</h2></div>{action && <button onClick={onAction} className="text-action">{action} ↗</button>}</div>{loading && items.length===0 ? <Loader/> : error && items.length===0 ? <ErrorBox message={error} action="RETRY" onAction={retry}/> : items.length ? <div className={grid?'poster-grid':'poster-row'}>{items.map(x=><Poster key={x.id} item={x} onClick={()=>openDetail(x)} compact={!grid}/>)}</div> : <Empty>No titles are available right now.</Empty>}</section>; }
