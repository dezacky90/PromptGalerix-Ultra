import { useState, useEffect } from 'react';

interface VideoEmbedCheckResult {
  canEmbed: boolean;
  isChecking: boolean;
  error: string | null;
}

export function useVideoEmbedCheck(videoUrl: string): VideoEmbedCheckResult {
  const [canEmbed, setCanEmbed] = useState(true);
  const [isChecking, setIsChecking] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    async function checkEmbedAvailability() {
      if (!videoUrl) {
        setCanEmbed(false);
        setError('No video URL provided');
        return;
      }

      setIsChecking(true);
      setError(null);

      try {
        const controller = new AbortController();
        const timeoutId = setTimeout(() => controller.abort(), 3000);

        const response = await fetch(videoUrl, {
          method: 'HEAD',
          signal: controller.signal,
          mode: 'no-cors',
        });

        clearTimeout(timeoutId);
        setCanEmbed(true);
      } catch (err) {
        if (err instanceof Error && err.name === 'AbortError') {
          setError('Connection timeout');
        } else {
          setError('Cannot verify embed availability');
        }
        setCanEmbed(true);
      } finally {
        setIsChecking(false);
      }
    }

    checkEmbedAvailability();
  }, [videoUrl]);

  return { canEmbed, isChecking, error };
}

export function extractYouTubeVideoId(url: string): string | null {
  const patterns = [
    /(?:youtube\.com\/watch\?v=|youtu\.be\/)([a-zA-Z0-9_-]{11})/,
    /youtube\.com\/embed\/([a-zA-Z0-9_-]{11})/,
    /youtube\.com\/shorts\/([a-zA-Z0-9_-]{11})/,
    /m\.youtube\.com\/watch\?v=([a-zA-Z0-9_-]{11})/,
    /youtube-nocookie\.com\/embed\/([a-zA-Z0-9_-]{11})/,
  ];

  for (const pattern of patterns) {
    const match = url.match(pattern);
    if (match && match[1]) {
      return match[1];
    }
  }

  return null;
}

export function isYouTubeUrl(url: string): boolean {
  return url.includes('youtube.com') || url.includes('youtu.be') || url.includes('youtube-nocookie.com');
}

export function getYouTubeWatchUrl(videoId: string): string {
  return `https://www.youtube.com/watch?v=${videoId}`;
}

export function getYouTubeEmbedUrl(videoId: string, autoplay: boolean = false): string {
  const params = new URLSearchParams({
    rel: '0',
    modestbranding: '1',
    enablejsapi: '1',
  });

  if (autoplay) {
    params.set('autoplay', '1');
  }

  return `https://www.youtube-nocookie.com/embed/${videoId}?${params.toString()}`;
}
