export interface VimeoOEmbedResponse {
  type: string;
  version: string;
  title: string;
  author_name: string;
  author_url: string;
  provider_name: string;
  provider_url: string;
  thumbnail_url: string;
  thumbnail_width: number;
  thumbnail_height: number;
  html: string;
  width: number;
  height: number;
  duration: number;
  video_id: number;
  uri: string;
  is_plus: boolean;
}

export interface VimeoEmbedCheckResult {
  canEmbed: boolean;
  isPrivate: boolean;
  requiresAuth: boolean;
  error: string | null;
  data?: VimeoOEmbedResponse;
}

export async function checkVimeoEmbedPermissions(videoId: string): Promise<VimeoEmbedCheckResult> {
  try {
    const oembedUrl = `https://vimeo.com/api/oembed.json?url=https://vimeo.com/${videoId}`;

    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 5000);

    const response = await fetch(oembedUrl, {
      signal: controller.signal,
    });

    clearTimeout(timeoutId);

    if (!response.ok) {
      if (response.status === 403) {
        return {
          canEmbed: false,
          isPrivate: true,
          requiresAuth: false,
          error: 'Video is private or embedding is disabled',
        };
      }

      if (response.status === 404) {
        return {
          canEmbed: false,
          isPrivate: false,
          requiresAuth: false,
          error: 'Video not found',
        };
      }

      return {
        canEmbed: false,
        isPrivate: false,
        requiresAuth: false,
        error: `HTTP ${response.status}: ${response.statusText}`,
      };
    }

    const data: VimeoOEmbedResponse = await response.json();

    return {
      canEmbed: true,
      isPrivate: false,
      requiresAuth: false,
      error: null,
      data,
    };
  } catch (err) {
    if (err instanceof Error) {
      if (err.name === 'AbortError') {
        return {
          canEmbed: false,
          isPrivate: false,
          requiresAuth: false,
          error: 'Connection timeout - Vimeo may be blocked by your network',
        };
      }

      return {
        canEmbed: false,
        isPrivate: false,
        requiresAuth: false,
        error: `Network error: ${err.message}`,
      };
    }

    return {
      canEmbed: false,
      isPrivate: false,
      requiresAuth: false,
      error: 'Unknown error occurred',
    };
  }
}

export async function testVimeoDomainConnectivity(): Promise<boolean> {
  try {
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 3000);

    await fetch('https://player.vimeo.com/video/76979871', {
      method: 'HEAD',
      mode: 'no-cors',
      signal: controller.signal,
    });

    clearTimeout(timeoutId);
    return true;
  } catch {
    return false;
  }
}

export function getVimeoAlternativeEmbedUrls(videoId: string, autoplay: boolean = false, hash?: string): string[] {
  const baseParams = new URLSearchParams({
    title: '1',
    byline: '1',
    portrait: '0',
    dnt: '1',
    playsinline: '1',
  });

  if (autoplay) {
    baseParams.set('autoplay', '1');
    baseParams.set('muted', '0');
  }

  if (hash) {
    baseParams.set('h', hash);
  }

  const urls = [
    `https://player.vimeo.com/video/${videoId}?${baseParams.toString()}`,
  ];

  if (hash) {
    urls.unshift(`https://player.vimeo.com/video/${videoId}?${baseParams.toString()}&h=${hash}`);
  }

  urls.push(`https://player.vimeo.com/video/${videoId}?${baseParams.toString()}&transparent=0`);

  return urls;
}

export function extractVimeoHashFromUrl(url: string): string | null {
  const hashPattern = /vimeo\.com\/\d+\/([a-zA-Z0-9]+)/;
  const match = url.match(hashPattern);
  if (match && match[1]) {
    return match[1];
  }

  try {
    const urlObj = new URL(url);
    const hParam = urlObj.searchParams.get('h');
    if (hParam) {
      return hParam;
    }
  } catch {
    return null;
  }

  return null;
}

export function getVimeoDirectUrl(videoId: string, hash?: string): string {
  if (hash) {
    return `https://vimeo.com/${videoId}/${hash}`;
  }
  return `https://vimeo.com/${videoId}`;
}
