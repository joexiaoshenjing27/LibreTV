const DEFAULT_SOURCES = [
  { key: 'env_0', name: '暴风资源', url: 'https://bfzyapi.com/api.php/provide/vod', isAdult: false },
  { key: 'env_1', name: '非凡资源', url: 'https://cj.ffzyapi.com/api.php/provide/vod', isAdult: false },
  { key: 'env_2', name: '量子资源', url: 'https://cj.lziapi.com/api.php/provide/vod', isAdult: false },
  { key: 'env_3', name: '无尽资源', url: 'https://api.wujinapi.me/api.php/provide/vod', isAdult: false },
  { key: 'env_4', name: '光速资源', url: 'https://api.guangsuapi.com/api.php/provide/vod', isAdult: false },
  { key: 'env_5', name: '极速资源', url: 'https://jszyapi.com/api.php/provide/vod', isAdult: false },
  { key: 'env_6', name: '如意资源', url: 'https://cj.rycjapi.com/api.php/provide/vod', isAdult: false },
  { key: 'env_7', name: '360资源', url: 'https://360zy.com/api.php/provide/vod', isAdult: false },
  { key: 'env_8', name: '红牛资源', url: 'https://www.hongniuzy2.com/api.php/provide/vod', isAdult: false },
  { key: 'env_9', name: '索尼资源', url: 'https://suoniapi.com/api.php/provide/vod', isAdult: false },
  { key: 'env_10', name: 'ikun资源', url: 'https://ikunzyapi.com/api.php/provide/vod', isAdult: false },
  { key: 'env_11', name: '百度资源', url: 'https://api.apibdzy.com/api.php/provide/vod', isAdult: false },
];

const DEFAULT_LIVE_SOURCES = [
  { key: 'envlive_0', name: 'APTV综合源', url: 'https://raw.githubusercontent.com/Kimentanm/aptv/master/m3u/iptv.m3u' },
  { key: 'envlive_1', name: 'YanG-1989综合源', url: 'https://raw.githubusercontent.com/YanG-1989/m3u/main/Gather.m3u' },
];

const UA =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';

const CORS_HEADERS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, POST, DELETE, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type, Range',
  'Access-Control-Expose-Headers': 'Content-Length, Content-Range, Content-Type',
};

function jsonResponse(data, status = 200, extraHeaders = {}) {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      ...CORS_HEADERS,
      ...extraHeaders,
    },
  });
}

function isHttpUrl(url) {
  return typeof url === 'string' && /^https?:\/\//i.test(url.trim());
}

function isAdultText(text) {
  return /伦理|福利|情色|三级|AV|成人|写真|无码|有码|里番/i.test(text || '');
}

function normalizeTitle(s) {
  return (s || '').toLowerCase().replace(/[\s·•:：\-—_,.，。!！?？()（）【】[\]《》<>""''`]/g, '');
}

function parsePlayUrls(playFromRaw, playUrlRaw) {
  const fromList = String(playFromRaw || '').split('$$$');
  const groupList = String(playUrlRaw || '').split('$$$');
  let bestIdx = 0;
  for (let i = 0; i < fromList.length; i++) {
    if (/m3u8/i.test(fromList[i]) || (groupList[i] && /\.m3u8/i.test(groupList[i]))) {
      bestIdx = i;
      break;
    }
  }
  const chosen = groupList[bestIdx] || groupList[0] || '';
  const items = [];
  for (const seg of chosen.split('#')) {
    const t = seg.trim();
    if (!t) continue;
    const parts = t.split('$');
    const url = (parts.length > 1 ? parts[parts.length - 1] : parts[0]).trim();
    if (!isHttpUrl(url)) continue;
    const name = parts.length > 1 ? parts.slice(0, -1).join('$').trim() : undefined;
    items.push({ url, name });
  }
  return items;
}

async function fetchWithTimeout(url, options = {}, timeoutMs = 8000) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(new Error('timeout')), timeoutMs);
  try {
    return await fetch(url, {
      ...options,
      signal: controller.signal,
      headers: {
        'User-Agent': UA,
        Accept: '*/*',
        ...(options.headers || {}),
      },
    });
  } finally {
    clearTimeout(timer);
  }
}

async function searchSingleSource(source, wd) {
  const start = Date.now();
  if (!isHttpUrl(source?.url)) {
    return { sourceKey: source?.key || '', ok: false, list: [], error: '无效的源地址', ms: 0 };
  }
  const base = source.url.trim().replace(/\/+$/, '');
  const api = `${base}?ac=videolist&wd=${encodeURIComponent(wd)}&pg=1`;
  try {
    const res = await fetchWithTimeout(api, { headers: { Accept: 'application/json' } }, 8000);
    if (!res.ok) {
      return { sourceKey: source.key, ok: false, list: [], error: `HTTP ${res.status}`, ms: Date.now() - start };
    }
    const text = await res.text();
    const data = JSON.parse(text);
    const rawList = Array.isArray(data?.list) ? data.list : [];
    const list = rawList.map((item) => ({
      sourceKey: source.key,
      sourceName: source.name,
      vodId: String(item.vod_id ?? ''),
      name: String(item.vod_name || ''),
      pic: item.vod_pic || undefined,
      typeName: item.type_name || undefined,
      year: item.vod_year || undefined,
      area: item.vod_area || undefined,
      remarks: item.vod_remarks || undefined,
      sourceUrl: base,
      isAdult: source.isAdult === true || isAdultText(item.type_name),
    }));
    return { sourceKey: source.key, ok: true, list, ms: Date.now() - start };
  } catch (err) {
    const timedOut = err && (err.name === 'AbortError' || /timeout/i.test(String(err.message)));
    return {
      sourceKey: source.key,
      ok: false,
      list: [],
      error: timedOut ? '请求超时 (>8s)' : err instanceof Error ? err.message : '请求失败',
      timedOut,
      ms: Date.now() - start,
    };
  }
}

function aggregateOutcomes(outcomes, wd, filterAdult) {
  const seen = new Set();
  const qNorm = normalizeTitle(wd);
  let list = outcomes
    .flatMap((o) => o?.list || [])
    .filter((item) => {
      const k = `${item.sourceKey}_${item.vodId}`;
      if (seen.has(k)) return false;
      seen.add(k);
      if (filterAdult && item.isAdult) return false;
      return true;
    });

  if (qNorm) {
    const relevant = list.filter((it) => normalizeTitle(it.name).includes(qNorm));
    if (relevant.length > 0) list = relevant;
  }

  list.sort((a, b) => {
    const aExact = normalizeTitle(a.name) === qNorm ? 0 : 1;
    const bExact = normalizeTitle(b.name) === qNorm ? 0 : 1;
    if (aExact !== bExact) return aExact - bExact;
    const nc = (a.name || '').localeCompare(b.name || '', 'zh-Hans-CN');
    if (nc !== 0) return nc;
    return (a.sourceName || '').localeCompare(b.sourceName || '', 'zh-Hans-CN');
  });

  const failures = outcomes
    .filter((o) => o && !o.ok)
    .map((o) => ({ sourceKey: o.sourceKey, error: o.error || '请求失败', timedOut: o.timedOut }));

  return { list, failures };
}

function rewriteM3u8ForProxy(content, baseUrl, workerOrigin, proxyPath) {
  const prefix = `${workerOrigin}${proxyPath}?url=`;
  const makeAbs = (u) => {
    try {
      return new URL(u, baseUrl).href;
    } catch {
      return u;
    }
  };
  const uriTags = ['#EXT-X-KEY', '#EXT-X-MAP', '#EXT-X-MEDIA:', '#EXT-X-I-FRAME-STREAM-INF', '#EXT-X-SESSION-KEY'];
  return content
    .split('\n')
    .map((line) => {
      if (uriTags.some((t) => line.startsWith(t))) {
        return line.replace(/(URI=")([^"]+)(")/g, (m, p1, uri, p2) => {
          if (/^https?:\/\/|^\/api\//.test(uri) && uri.includes(`${proxyPath}?url=`)) return m;
          return `${p1}${prefix}${encodeURIComponent(makeAbs(uri))}${p2}`;
        });
      }
      const trimmed = line.trim();
      if (!trimmed || trimmed.startsWith('#')) return line;
      if (trimmed.includes(`${proxyPath}?url=`)) return line;
      return `${prefix}${encodeURIComponent(makeAbs(trimmed))}`;
    })
    .join('\n');
}

async function handleProxy(req, url, proxyPath) {
  const target = (url.searchParams.get('url') || '').trim();
  if (!isHttpUrl(target)) {
    return jsonResponse({ error: '无效的代理地址' }, 400);
  }
  let targetOrigin = '';
  try {
    targetOrigin = new URL(target).origin;
  } catch {
    return jsonResponse({ error: '无效的代理地址' }, 400);
  }

  const reqHeaders = {
    'User-Agent': UA,
    Referer: `${targetOrigin}/`,
    Origin: targetOrigin,
  };
  const range = req.headers.get('Range');
  if (range) reqHeaders.Range = range;

  try {
    const upstream = await fetchWithTimeout(target, { headers: reqHeaders }, 15000);
    const contentType = upstream.headers.get('content-type') || '';
    const isM3u8 =
      /mpegurl|m3u8/i.test(contentType) || /\.m3u8(\?|$)/i.test(target);

    if (isM3u8 && upstream.ok) {
      const text = await upstream.text();
      if (text.trimStart().startsWith('#EXTM3U')) {
        const rewritten = rewriteM3u8ForProxy(text, upstream.url || target, url.origin, proxyPath);
        return new Response(rewritten, {
          status: upstream.status,
          headers: {
            'Content-Type': 'application/vnd.apple.mpegurl; charset=utf-8',
            'Cache-Control': 'no-store',
            ...CORS_HEADERS,
          },
        });
      }
      return new Response(text, {
        status: upstream.status,
        headers: {
          'Content-Type': contentType || 'text/plain; charset=utf-8',
          ...CORS_HEADERS,
        },
      });
    }

    const respHeaders = new Headers(CORS_HEADERS);
    for (const h of ['content-type', 'content-length', 'content-range', 'accept-ranges', 'cache-control']) {
      const v = upstream.headers.get(h);
      if (v) respHeaders.set(h, v);
    }
    return new Response(upstream.body, {
      status: upstream.status,
      headers: respHeaders,
    });
  } catch (err) {
    return jsonResponse({ error: err instanceof Error ? err.message : '代理请求失败' }, 502);
  }
}

function parseM3uPlaylist(text) {
  const lines = text.split(/\r?\n/);
  const channels = [];
  const groupSet = new Set();
  let current = null;

  for (const rawLine of lines) {
    const line = rawLine.trim();
    if (!line) continue;
    if (line.startsWith('#EXTINF:')) {
      const tvgId = (line.match(/tvg-id="([^"]*)"/i) || [])[1] || undefined;
      const tvgName = (line.match(/tvg-name="([^"]*)"/i) || [])[1] || undefined;
      const logo = (line.match(/tvg-logo="([^"]*)"/i) || [])[1] || undefined;
      const group = (line.match(/group-title="([^"]*)"/i) || [])[1] || undefined;
      const commaIdx = line.lastIndexOf(',');
      const name = commaIdx >= 0 ? line.slice(commaIdx + 1).trim() : tvgName || '未命名频道';
      current = { tvgId, rawName: tvgName, logo, group, name };
    } else if (!line.startsWith('#') && current) {
      if (isHttpUrl(line)) {
        const id = current.tvgId || `ch_${channels.length}`;
        if (current.group) groupSet.add(current.group);
        channels.push({
          id,
          name: current.name || id,
          url: line,
          logo: current.logo || undefined,
          group: current.group || undefined,
          tvgId: current.tvgId || undefined,
          rawName: current.rawName || undefined,
        });
      }
      current = null;
    }
  }
  return { channels, groups: Array.from(groupSet) };
}

export default {
  async fetch(req) {
    if (req.method === 'OPTIONS') {
      return new Response(null, { status: 204, headers: CORS_HEADERS });
    }

    const url = new URL(req.url);
    const path = url.pathname;

    if (path === '/' || path === '/health') {
      return jsonResponse({
        ok: true,
        service: 'libretv-api',
        mode: 'cloudflare-worker',
        sources: DEFAULT_SOURCES.length,
        liveSources: DEFAULT_LIVE_SOURCES.length,
        frontend: 'https://joexiaoshenjing27.github.io/LibreTV/',
      });
    }

    if (path === '/api/status') {
      return jsonResponse({
        passwordRequired: true,
        verified: true,
        version: '2.24.6-cf',
        defaultSources: DEFAULT_SOURCES,
        defaultLiveSources: DEFAULT_LIVE_SOURCES,
        defaultSubscriptions: [],
        defaultRecommendSource: null,
        defaultImageMode: null,
      });
    }

    if (path === '/api/auth') {
      return jsonResponse({ success: true });
    }

    if (path === '/api/search' && req.method === 'POST') {
      let body;
      try {
        body = await req.json();
      } catch {
        return jsonResponse({ error: '请求格式错误' }, 400);
      }
      const wd = String(body?.wd || '').trim();
      if (!wd || wd.length > 100) return jsonResponse({ error: '搜索关键词无效' }, 400);
      const sources = Array.isArray(body?.sources) && body.sources.length > 0 ? body.sources.slice(0, 50) : DEFAULT_SOURCES;
      const filterAdult = body?.filterAdult !== false;

      if (url.searchParams.get('stream') === '1') {
        const encoder = new TextEncoder();
        const stream = new ReadableStream({
          async start(controller) {
            const send = (evt) => {
              try {
                controller.enqueue(encoder.encode(JSON.stringify(evt) + '\n'));
              } catch {}
            };
            const outcomes = new Array(sources.length);
            await Promise.all(
              sources.map(async (source, i) => {
                const outcome = await searchSingleSource(source, wd);
                outcomes[i] = outcome;
                const { list } = aggregateOutcomes([outcome], wd, filterAdult);
                send({ type: 'source', ...outcome, list });
              })
            );
            const payload = aggregateOutcomes(outcomes, wd, filterAdult);
            send({ type: 'done', list: payload.list, failures: payload.failures });
            try {
              controller.close();
            } catch {}
          },
        });
        return new Response(stream, {
          headers: {
            'Content-Type': 'application/x-ndjson; charset=utf-8',
            'Cache-Control': 'no-store',
            ...CORS_HEADERS,
          },
        });
      }

      const outcomes = await Promise.all(sources.map((s) => searchSingleSource(s, wd)));
      return jsonResponse(aggregateOutcomes(outcomes, wd, filterAdult));
    }

    if (path === '/api/detail' && req.method === 'GET') {
      const id = (url.searchParams.get('id') || '').trim();
      let source = null;
      try {
        source = JSON.parse(url.searchParams.get('source') || 'null');
      } catch {}
      if (!id || !/^[\w-]+$/.test(id)) return jsonResponse({ error: '无效的视频ID' }, 400);
      if (!source || !isHttpUrl(source.url)) return jsonResponse({ error: '无效的点播源配置' }, 400);

      const base = source.url.trim().replace(/\/+$/, '');
      const api = `${base}?ac=detail&ids=${encodeURIComponent(id)}`;
      try {
        const res = await fetchWithTimeout(api, { headers: { Accept: 'application/json' } }, 10000);
        if (!res.ok) return jsonResponse({ error: `HTTP ${res.status}` }, 502);
        const data = await res.json();
        const item = Array.isArray(data?.list) ? data.list[0] : null;
        if (!item) return jsonResponse({ error: '未找到播放资源' }, 404);
        const episodeItems = parsePlayUrls(item.vod_play_from, item.vod_play_url);
        if (episodeItems.length === 0) return jsonResponse({ error: '未找到播放资源' }, 404);
        return jsonResponse({
          episodes: episodeItems.map((e) => e.url),
          episodeItems,
          videoInfo: {
            title: item.vod_name || undefined,
            cover: item.vod_pic || undefined,
            desc: item.vod_content || item.vod_blurb || undefined,
            typeName: item.type_name || undefined,
            year: item.vod_year || undefined,
            area: item.vod_area || undefined,
            director: item.vod_director || undefined,
            actor: item.vod_actor || undefined,
            remarks: item.vod_remarks || undefined,
            sourceKey: source.key,
            sourceName: source.name,
            sourceUrl: base,
          },
        });
      } catch (err) {
        return jsonResponse({ error: err instanceof Error ? err.message : '获取详情失败' }, 502);
      }
    }

    if (path === '/api/proxy') {
      return handleProxy(req, url, '/api/proxy');
    }

    if (path === '/api/live/stream') {
      return handleProxy(req, url, '/api/live/stream');
    }

    if (path === '/api/live/playlist' && req.method === 'GET') {
      const target = (url.searchParams.get('url') || '').trim();
      if (!isHttpUrl(target)) return jsonResponse({ error: '无效的直播源地址' }, 400);
      try {
        const res = await fetchWithTimeout(target, {}, 12000);
        if (!res.ok) return jsonResponse({ error: `HTTP ${res.status}` }, 502);
        const text = await res.text();
        if (url.searchParams.get('format') === 'm3u') {
          return new Response(text, {
            headers: {
              'Content-Type': 'audio/x-mpegurl; charset=utf-8',
              ...CORS_HEADERS,
            },
          });
        }
        return jsonResponse(parseM3uPlaylist(text));
      } catch (err) {
        return jsonResponse({ error: err instanceof Error ? err.message : '获取直播列表失败' }, 502);
      }
    }

    if (path === '/api/live/probe' && req.method === 'POST') {
      let body;
      try {
        body = await req.json();
      } catch {
        return jsonResponse({ error: '请求格式错误' }, 400);
      }
      const urls = Array.isArray(body?.urls) ? body.urls.slice(0, 50) : [];
      const probeOne = async (target) => {
        const start = Date.now();
        try {
          const res = await fetchWithTimeout(target, { method: 'GET' }, 5000);
          return { url: target, ok: res.ok, status: res.status, ms: Date.now() - start, level: 'head' };
        } catch (err) {
          return {
            url: target,
            ok: false,
            ms: Date.now() - start,
            error: err instanceof Error ? err.message : 'failed',
            timedOut: err?.name === 'AbortError',
          };
        }
      };
      if (url.searchParams.get('stream') === '1') {
        const encoder = new TextEncoder();
        const stream = new ReadableStream({
          async start(controller) {
            await Promise.all(
              urls.map(async (u) => {
                const r = await probeOne(u);
                try {
                  controller.enqueue(encoder.encode(JSON.stringify(r) + '\n'));
                } catch {}
              })
            );
            try {
              controller.close();
            } catch {}
          },
        });
        return new Response(stream, {
          headers: { 'Content-Type': 'application/x-ndjson; charset=utf-8', ...CORS_HEADERS },
        });
      }
      const results = await Promise.all(urls.map(probeOne));
      return jsonResponse({ results });
    }

    if (path === '/api/source/test' && req.method === 'POST') {
      let body;
      try {
        body = await req.json();
      } catch {
        return jsonResponse({ error: '请求格式错误' }, 400);
      }
      const target = String(body?.url || '').trim().replace(/\/+$/, '');
      if (!isHttpUrl(target)) return jsonResponse({ ok: false, ms: 0, error: '无效的地址' });
      const start = Date.now();
      try {
        const res = await fetchWithTimeout(`${target}?ac=list&wd=test&pg=1`, {}, 8000);
        if (!res.ok) return jsonResponse({ ok: false, ms: Date.now() - start, error: `HTTP ${res.status}` });
        const data = await res.json();
        return jsonResponse({ ok: true, ms: Date.now() - start, count: Array.isArray(data?.list) ? data.list.length : 0 });
      } catch (err) {
        return jsonResponse({ ok: false, ms: Date.now() - start, error: err instanceof Error ? err.message : '失败' });
      }
    }

    if (path === '/api/douban' && req.method === 'GET') {
      const type = url.searchParams.get('type') === 'tv' ? 'tv' : 'movie';
      const tag = url.searchParams.get('tag') || '热门';
      const pageStart = url.searchParams.get('pageStart') || '0';
      const pageSize = url.searchParams.get('pageSize') || '20';
      try {
        const api = `https://movie.douban.com/j/search_subjects?type=${type}&tag=${encodeURIComponent(tag)}&sort=recommend&page_limit=${encodeURIComponent(pageSize)}&page_start=${encodeURIComponent(pageStart)}`;
        const res = await fetchWithTimeout(api, { headers: { Referer: 'https://movie.douban.com/' } }, 8000);
        if (!res.ok) return jsonResponse({ items: [] });
        const data = await res.json();
        const items = (Array.isArray(data?.subjects) ? data.subjects : []).map((s) => ({
          id: String(s.id || ''),
          title: String(s.title || ''),
          cover: String(s.cover || ''),
          rating: s.rate ? String(s.rate) : undefined,
          isTv: type === 'tv',
        }));
        return jsonResponse({ items });
      } catch {
        return jsonResponse({ items: [] });
      }
    }

    if (path === '/api/bangumi/calendar' && req.method === 'GET') {
      try {
        const res = await fetchWithTimeout('https://api.bgm.tv/calendar', {}, 8000);
        if (!res.ok) return jsonResponse({ days: [] });
        const raw = await res.json();
        const days = (Array.isArray(raw) ? raw : []).map((d) => ({
          weekday: d?.weekday?.id || 1,
          items: (Array.isArray(d?.items) ? d.items : []).map((it) => ({
            id: String(it.id || ''),
            title: String(it.name_cn || it.name || ''),
            cover: it?.images?.large || it?.images?.common || '',
            rating: it?.rating?.score ? String(it.rating.score) : undefined,
            isTv: true,
          })),
        }));
        return jsonResponse({ days });
      } catch {
        return jsonResponse({ days: [] });
      }
    }

    if (path === '/api/hot-list' && req.method === 'GET') {
      return jsonResponse({ items: [] });
    }

    if (path === '/api/quality' && req.method === 'POST') {
      return new Response('', {
        headers: { 'Content-Type': 'application/x-ndjson; charset=utf-8', ...CORS_HEADERS },
      });
    }

    return jsonResponse({ error: `Not Found: ${path}` }, 404);
  },
};
