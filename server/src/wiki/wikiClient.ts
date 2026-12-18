const WIKI_API = 'https://hypixelskyblock.minecraft.wiki/api.php';
const WIKI_ORIGIN = 'https://hypixelskyblock.minecraft.wiki';
const USER_AGENT = 'SkyBlockMiningTracker/1.0 (Local Mining & Forging Planner)';

async function fetchJson<T>(params: Record<string, string>): Promise<T> {
  const url = new URL(WIKI_API);
  url.searchParams.set('format', 'json');
  for (const [k, v] of Object.entries(params)) {
    url.searchParams.set(k, v);
  }

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 15000);

  try {
    const res = await fetch(url.toString(), {
      headers: {
        'User-Agent': USER_AGENT,
        Accept: 'application/json',
      },
      signal: controller.signal,
    });
    if (!res.ok) {
      throw new Error(`Wiki API HTTP ${res.status}: ${res.statusText}`);
    }
    return (await res.json()) as T;
  } finally {
    clearTimeout(timeout);
  }
}

export interface WikiPageResult {
  title: string;
  wikitext: string;
  images: string[];
  missing: boolean;
}

export class WikiClient {
  public async fetchPageWikitext(title: string): Promise<WikiPageResult> {
    const data = await fetchJson<any>({
      action: 'query',
      titles: title,
      redirects: '1',
      prop: 'revisions|images',
      rvprop: 'content',
      rvslots: 'main',
      imlimit: '30',
    });

    const pages = data?.query?.pages ?? {};
    const firstKey = Object.keys(pages)[0];
    if (!firstKey || firstKey === '-1' || pages[firstKey]?.missing !== undefined) {
      return { title, wikitext: '', images: [], missing: true };
    }

    const page = pages[firstKey];
    const wikitext: string = page?.revisions?.[0]?.slots?.main?.['*'] ?? '';
    const images: string[] = Array.isArray(page?.images)
      ? page.images.map((im: any) => String(im.title || '')).filter(Boolean)
      : [];

    return {
      title: page.title || title,
      wikitext,
      images,
      missing: false,
    };
  }

  public async expandDrlTemplate(itemName: string): Promise<string> {
    const data = await fetchJson<any>({
      action: 'expandtemplates',
      text: `{{DRL|/${itemName}/}}`,
      prop: 'wikitext',
    });
    return String(data?.expandtemplates?.wikitext ?? '');
  }

  public async resolveSlotIconUrl(itemName: string): Promise<{ imageUrl: string | null; fileName: string | null }> {
    const data = await fetchJson<any>({
      action: 'parse',
      text: `{{Slot|${itemName}}}`,
      prop: 'text|images',
    });

    const html: string = String(data?.parse?.text?.['*'] ?? '');
    const images: string[] = Array.isArray(data?.parse?.images) ? data.parse.images : [];

    // Prefer 64px or 32px thumb src from rendered HTML
    const imgMatch = html.match(/<img[^>]+src="([^"]+)"/i);
    if (imgMatch) {
      let src = imgMatch[1];
      // Prefer 2x srcset if available for sharper rendering
      const srcsetMatch = html.match(/srcset="([^\s"]+)\s+2x"/i);
      if (srcsetMatch) {
        src = srcsetMatch[1];
      }
      if (src.startsWith('/')) {
        src = `${WIKI_ORIGIN}${src}`;
      }
      return { imageUrl: src, fileName: images[0] ?? null };
    }

    return { imageUrl: null, fileName: images[0] ?? null };
  }

  public async resolveFileUrl(fileTitle: string): Promise<string | null> {
    const normalized = fileTitle.startsWith('File:') ? fileTitle : `File:${fileTitle}`;
    const data = await fetchJson<any>({
      action: 'query',
      titles: normalized,
      redirects: '1',
      prop: 'imageinfo',
      iiprop: 'url',
    });

    const pages = data?.query?.pages ?? {};
    const firstKey = Object.keys(pages)[0];
    if (!firstKey || firstKey === '-1') return null;
    const url = pages[firstKey]?.imageinfo?.[0]?.url;
    return url ? String(url) : null;
  }

  public async resolveFileUrlsBatch(fileTitles: string[]): Promise<Map<string, string>> {
    const result = new Map<string, string>();
    const unique = [...new Set(fileTitles.map((t) => (t.startsWith('File:') ? t : `File:${t}`)))];
    const CHUNK = 40;

    for (let i = 0; i < unique.length; i += CHUNK) {
      const batch = unique.slice(i, i + CHUNK);
      const data = await fetchJson<any>({
        action: 'query',
        titles: batch.join('|'),
        redirects: '1',
        prop: 'imageinfo',
        iiprop: 'url',
      });

      const normMap = new Map<string, string>();
      for (const n of data?.query?.normalized ?? []) {
        if (n.from && n.to) normMap.set(String(n.from), String(n.to));
      }
      const redirectMap = new Map<string, string>();
      for (const r of data?.query?.redirects ?? []) {
        if (r.from && r.to) redirectMap.set(String(r.from), String(r.to));
      }

      const urlByFinalTitle = new Map<string, string>();
      for (const page of Object.values<any>(data?.query?.pages ?? {})) {
        const url = page?.imageinfo?.[0]?.url;
        if (page?.title && url) {
          urlByFinalTitle.set(String(page.title), String(url));
        }
      }

      for (const reqTitle of batch) {
        let cur = normMap.get(reqTitle) ?? reqTitle;
        const visited = new Set<string>();
        while (redirectMap.has(cur) && !visited.has(cur)) {
          visited.add(cur);
          cur = redirectMap.get(cur)!;
        }
        const resolvedUrl = urlByFinalTitle.get(cur);
        if (resolvedUrl) {
          result.set(reqTitle, resolvedUrl);
        }
      }
    }

    return result;
  }

  public async downloadBinary(url: string): Promise<{ buffer: Buffer; contentType: string }> {
    const attemptDownload = async () => {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 15000);
      try {
        const res = await fetch(url, {
          headers: { 'User-Agent': USER_AGENT },
          signal: controller.signal,
        });
        if (!res.ok) {
          const err = new Error(`Icon download HTTP ${res.status}`) as Error & { status?: number };
          err.status = res.status;
          throw err;
        }
        const arr = await res.arrayBuffer();
        const contentType = res.headers.get('content-type') || 'image/png';
        return { buffer: Buffer.from(arr), contentType };
      } finally {
        clearTimeout(timeout);
      }
    };

    try {
      return await attemptDownload();
    } catch (err) {
      const status = (err as { status?: number })?.status;
      if (status === 429 || (status !== undefined && status >= 500)) {
        await new Promise((r) => setTimeout(r, 400));
        return attemptDownload();
      }
      throw err;
    }
  }
}
