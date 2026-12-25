import React, { useEffect, useRef } from 'react';

interface YTPlayerInstance {
  playVideo: () => void;
  pauseVideo: () => void;
  mute: () => void;
  unMute: () => void;
  isMuted: () => boolean;
  setVolume: (volume: number) => void;
  getPlayerState: () => number;
  seekTo: (seconds: number, allowSeekAhead?: boolean) => void;
  destroy: () => void;
}

interface YTPlayerEvent {
  target: YTPlayerInstance;
  data: number;
}

interface YTNamespace {
  Player: new (
    element: HTMLElement | string,
    config: {
      videoId: string;
      width?: string | number;
      height?: string | number;
      playerVars?: Record<string, string | number>;
      events?: {
        onReady?: (event: YTPlayerEvent) => void;
        onStateChange?: (event: YTPlayerEvent) => void;
        onError?: (event: YTPlayerEvent) => void;
      };
    }
  ) => YTPlayerInstance;
  PlayerState?: {
    ENDED: number;
    PLAYING: number;
    PAUSED: number;
    BUFFERING: number;
    CUED: number;
  };
}

declare global {
  interface Window {
    YT?: YTNamespace;
    onYouTubeIframeAPIReady?: () => void;
  }
}

const YT_STATE_ENDED = 0;
const YT_STATE_PLAYING = 1;

let ytApiPromise: Promise<YTNamespace> | null = null;

function loadYouTubeIframeApi(): Promise<YTNamespace> {
  if (typeof window === 'undefined') {
    return Promise.reject(new Error('Window is not available'));
  }
  if (window.YT && typeof window.YT.Player === 'function') {
    return Promise.resolve(window.YT);
  }
  if (ytApiPromise) {
    return ytApiPromise;
  }
  ytApiPromise = new Promise<YTNamespace>((resolve, reject) => {
    const existingScript = document.querySelector<HTMLScriptElement>(
      'script[src="https://www.youtube.com/iframe_api"]'
    );

    const prevCallback = window.onYouTubeIframeAPIReady;
    const timeoutId = window.setTimeout(() => {
      ytApiPromise = null;
      reject(new Error('YouTube IFrame API timed out'));
    }, 15000);

    window.onYouTubeIframeAPIReady = () => {
      window.clearTimeout(timeoutId);
      if (typeof prevCallback === 'function') {
        try {
          prevCallback();
        } catch {
          // ignore previous listener errors
        }
      }
      if (window.YT && typeof window.YT.Player === 'function') {
        resolve(window.YT);
      } else {
        ytApiPromise = null;
        reject(new Error('YouTube IFrame API missing Player constructor'));
      }
    };

    if (!existingScript) {
      const script = document.createElement('script');
      script.src = 'https://www.youtube.com/iframe_api';
      script.async = true;
      script.onerror = () => {
        window.clearTimeout(timeoutId);
        ytApiPromise = null;
        reject(new Error('Failed to load YouTube IFrame API script'));
      };
      document.head.appendChild(script);
    }
  });
  return ytApiPromise;
}

interface BackgroundMusicPlayerProps {
  videoId: string;
  enabled: boolean;
  muted: boolean;
  volume: number; // 0..1
  onFallbackChange?: (usingFallback: boolean) => void;
}

export function BackgroundMusicPlayer({
  videoId,
  enabled,
  muted,
  volume,
  onFallbackChange,
}: BackgroundMusicPlayerProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const playerRef = useRef<YTPlayerInstance | null>(null);
  const readyRef = useRef(false);
  const isPlayingRef = useRef(false);
  const failedRef = useRef(false);

  // Keep latest props available inside async YouTube callbacks & gesture retry handlers
  const enabledRef = useRef(enabled);
  const mutedRef = useRef(muted);
  const volumeRef = useRef(volume);
  const onFallbackChangeRef = useRef(onFallbackChange);

  enabledRef.current = enabled;
  mutedRef.current = muted;
  volumeRef.current = volume;
  onFallbackChangeRef.current = onFallbackChange;

  const syncPlayback = () => {
    const player = playerRef.current;
    if (!player || !readyRef.current || failedRef.current) return;
    try {
      const pct = Math.round(Math.max(0, Math.min(1, volumeRef.current)) * 100);
      player.setVolume(pct);

      if (mutedRef.current || pct <= 0) {
        player.mute();
        return;
      }

      player.unMute();
      if (enabledRef.current) {
        const state = player.getPlayerState();
        if (state !== YT_STATE_PLAYING) {
          player.playVideo();
        }
      } else {
        player.pauseVideo();
      }
    } catch {
      // ignore transient YouTube player state errors
    }
  };

  useEffect(() => {
    let cancelled = false;
    failedRef.current = false;
    readyRef.current = false;
    isPlayingRef.current = false;
    onFallbackChangeRef.current?.(false);

    const mountNode = containerRef.current;
    if (!mountNode) return;

    // Fresh inner div so YouTube's iframe replacement doesn't clash with React DOM reconciliation
    mountNode.innerHTML = '';
    const targetEl = document.createElement('div');
    mountNode.appendChild(targetEl);

    loadYouTubeIframeApi()
      .then((YT) => {
        if (cancelled) return;
        const player = new YT.Player(targetEl, {
          videoId,
          width: 200,
          height: 113,
          playerVars: {
            autoplay: 0,
            controls: 0,
            disablekb: 1,
            fs: 0,
            iv_load_policy: 3,
            loop: 1,
            modestbranding: 1,
            playsinline: 1,
            playlist: videoId,
            rel: 0,
            origin: window.location.origin,
          },
          events: {
            onReady: (event) => {
              if (cancelled) return;
              playerRef.current = event.target;
              readyRef.current = true;
              onFallbackChangeRef.current?.(false);
              syncPlayback();
            },
            onStateChange: (event) => {
              if (cancelled) return;
              if (event.data === YT_STATE_PLAYING) {
                isPlayingRef.current = true;
              } else if (event.data === YT_STATE_ENDED) {
                isPlayingRef.current = false;
                if (enabledRef.current && !mutedRef.current && volumeRef.current > 0) {
                  try {
                    event.target.seekTo(0, true);
                    event.target.playVideo();
                  } catch {
                    // ignore
                  }
                }
              } else {
                isPlayingRef.current = false;
              }
            },
            onError: () => {
              if (cancelled) return;
              failedRef.current = true;
              isPlayingRef.current = false;
              onFallbackChangeRef.current?.(true);
            },
          },
        });
        playerRef.current = player;
      })
      .catch(() => {
        if (cancelled) return;
        failedRef.current = true;
        onFallbackChangeRef.current?.(true);
      });

    return () => {
      cancelled = true;
      readyRef.current = false;
      isPlayingRef.current = false;
      if (playerRef.current) {
        try {
          playerRef.current.destroy();
        } catch {
          // ignore
        }
        playerRef.current = null;
      }
      if (mountNode) {
        mountNode.innerHTML = '';
      }
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [videoId]);

  useEffect(() => {
    syncPlayback();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [enabled, muted, volume]);

  // Retry starting playback on the next user gesture if autoplay was blocked or player became ready after the tap
  useEffect(() => {
    if (!enabled || muted || volume <= 0) return;
    const handleGesture = () => {
      if (failedRef.current || isPlayingRef.current) return;
      syncPlayback();
    };
    window.addEventListener('pointerdown', handleGesture, { passive: true });
    window.addEventListener('keydown', handleGesture, { passive: true });
    return () => {
      window.removeEventListener('pointerdown', handleGesture);
      window.removeEventListener('keydown', handleGesture);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [enabled, muted, volume]);

  return (
    <div
      ref={containerRef}
      aria-hidden="true"
      tabIndex={-1}
      className="fixed bottom-0 left-0 w-[200px] h-[113px] opacity-0 pointer-events-none -z-10 overflow-hidden"
    />
  );
}
