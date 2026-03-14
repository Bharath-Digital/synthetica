'use client';

import {
  type ChangeEvent,
  type CSSProperties,
  type KeyboardEvent as ReactKeyboardEvent,
  useEffect,
  useId,
  useRef,
  useState,
} from 'react';

export interface VideoPlayerProps {
  videoUrl: string;
  thumbnailUrl?: string;
  width?: number | string;
  height?: number | string;
  caption?: string;
  onClose: () => void;
}

const SCRUBBER_STEP = 0.1;
const VOLUME_STEP = 0.05;

function formatTime(value: number): string {
  if (!Number.isFinite(value) || value < 0) {
    return '0:00';
  }

  const totalSeconds = Math.floor(value);
  const hours = Math.floor(totalSeconds / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;

  if (hours > 0) {
    return `${hours}:${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`;
  }

  return `${minutes}:${String(seconds).padStart(2, '0')}`;
}

function resolveDimension(value: number | string | undefined): string | number | undefined {
  if (typeof value === 'number') {
    return `${value}px`;
  }

  return value;
}

function isTypingTarget(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) {
    return false;
  }

  const tagName = target.tagName;

  return (
    target.isContentEditable ||
    tagName === 'INPUT' ||
    tagName === 'TEXTAREA' ||
    tagName === 'SELECT' ||
    tagName === 'BUTTON'
  );
}

export function VideoPlayer({
  videoUrl,
  thumbnailUrl,
  width,
  height,
  caption,
  onClose,
}: VideoPlayerProps) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  const captionId = useId();
  const [isPlaying, setIsPlaying] = useState(false);
  const [isMuted, setIsMuted] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [volume, setVolume] = useState(1);

  useEffect(() => {
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    return () => {
      document.body.style.overflow = previousOverflow;
    };
  }, []);

  useEffect(() => {
    panelRef.current?.focus();
  }, []);

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        onClose();
        return;
      }

      if (event.key !== ' ' || event.repeat || isTypingTarget(event.target)) {
        return;
      }

      event.preventDefault();
      const video = videoRef.current;

      if (!video) {
        return;
      }

      if (video.paused) {
        void video.play();
      } else {
        video.pause();
      }
    };

    window.addEventListener('keydown', handleKeyDown);

    return () => {
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [onClose]);

  useEffect(() => {
    const handleFullscreenChange = () => {
      setIsFullscreen(document.fullscreenElement === panelRef.current);
    };

    document.addEventListener('fullscreenchange', handleFullscreenChange);

    return () => {
      document.removeEventListener('fullscreenchange', handleFullscreenChange);
    };
  }, []);

  const togglePlayback = () => {
    const video = videoRef.current;

    if (!video) {
      return;
    }

    if (video.paused) {
      void video.play();
      return;
    }

    video.pause();
  };

  const handleProgressChange = (event: ChangeEvent<HTMLInputElement>) => {
    const nextTime = Number(event.target.value);
    const video = videoRef.current;

    if (!video || !Number.isFinite(nextTime)) {
      return;
    }

    video.currentTime = nextTime;
    setCurrentTime(nextTime);
  };

  const handleVolumeChange = (event: ChangeEvent<HTMLInputElement>) => {
    const nextVolume = Number(event.target.value);
    const video = videoRef.current;

    if (!video || !Number.isFinite(nextVolume)) {
      return;
    }

    video.volume = nextVolume;
    video.muted = nextVolume === 0;
    setVolume(nextVolume);
    setIsMuted(nextVolume === 0);
  };

  const toggleMute = () => {
    const video = videoRef.current;

    if (!video) {
      return;
    }

    const nextMuted = !video.muted;
    video.muted = nextMuted;
    setIsMuted(nextMuted);

    if (!nextMuted && video.volume === 0) {
      video.volume = 1;
      setVolume(1);
    }
  };

  const toggleFullscreen = async () => {
    const panel = panelRef.current;

    if (!panel) {
      return;
    }

    if (document.fullscreenElement === panel) {
      await document.exitFullscreen();
      return;
    }

    await panel.requestFullscreen();
  };

  const handlePanelKeyDown = (event: ReactKeyboardEvent<HTMLDivElement>) => {
    if (event.key === ' ') {
      event.preventDefault();
    }
  };

  const panelStyle: CSSProperties = {
    width: resolveDimension(width) ?? 'min(90vw, 960px)',
    maxWidth: '90vw',
    maxHeight: '85vh',
    border: '1px solid var(--color-border)',
    background: 'var(--color-bg-primary)',
    color: 'var(--color-text-primary)',
    borderRadius: '24px',
    boxShadow: '0 24px 80px rgba(0, 0, 0, 0.35)',
    overflow: 'hidden',
    display: 'flex',
    flexDirection: 'column',
  };

  const mediaFrameStyle: CSSProperties = {
    background: '#000',
    width: '100%',
    height: resolveDimension(height),
    maxHeight: 'calc(85vh - 140px)',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
  };

  return (
    <div
      aria-modal="true"
      aria-labelledby={caption ? captionId : undefined}
      role="dialog"
      onClick={(event) => {
        if (event.target === event.currentTarget) {
          onClose();
        }
      }}
      style={{
        position: 'fixed',
        inset: 0,
        zIndex: 1000,
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        padding: '24px',
        background: 'rgba(8, 12, 18, 0.62)',
        backdropFilter: 'blur(18px)',
        WebkitBackdropFilter: 'blur(18px)',
      }}
    >
      <div
        ref={panelRef}
        tabIndex={-1}
        onKeyDown={handlePanelKeyDown}
        style={panelStyle}
      >
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: '16px',
            padding: '16px 18px',
            borderBottom: '1px solid var(--color-border)',
          }}
        >
          <div
            style={{
              fontSize: '0.95rem',
              fontWeight: 600,
              letterSpacing: '0.01em',
            }}
          >
            Facebook Reel
          </div>
          <button
            aria-label="Close video player"
            onClick={onClose}
            type="button"
            style={{
              appearance: 'none',
              border: '1px solid var(--color-border)',
              background: 'transparent',
              color: 'var(--color-text-primary)',
              width: '40px',
              height: '40px',
              borderRadius: '999px',
              cursor: 'pointer',
              display: 'inline-flex',
              alignItems: 'center',
              justifyContent: 'center',
              fontSize: '1.2rem',
              lineHeight: 1,
            }}
          >
            ×
          </button>
        </div>

        <div style={mediaFrameStyle}>
          <video
            ref={videoRef}
            playsInline
            poster={thumbnailUrl}
            preload="metadata"
            src={videoUrl}
            onPlay={() => setIsPlaying(true)}
            onPause={() => setIsPlaying(false)}
            onEnded={() => setIsPlaying(false)}
            onTimeUpdate={(event) => setCurrentTime(event.currentTarget.currentTime)}
            onLoadedMetadata={(event) => {
              const { currentTime: loadedCurrentTime, duration: loadedDuration, muted, volume: loadedVolume } =
                event.currentTarget;
              setCurrentTime(loadedCurrentTime);
              setDuration(Number.isFinite(loadedDuration) ? loadedDuration : 0);
              setIsMuted(muted);
              setVolume(loadedVolume);
            }}
            onVolumeChange={(event) => {
              setVolume(event.currentTarget.volume);
              setIsMuted(event.currentTarget.muted);
            }}
            style={{
              width: '100%',
              height: '100%',
              maxHeight: 'calc(85vh - 140px)',
              objectFit: 'contain',
              background: '#000',
            }}
          />
        </div>

        <div
          style={{
            display: 'flex',
            flexDirection: 'column',
            gap: '14px',
            padding: '16px 18px 18px',
          }}
        >
          <div
            style={{
              display: 'flex',
              flexWrap: 'wrap',
              alignItems: 'center',
              gap: '12px',
            }}
          >
            <button
              aria-label={isPlaying ? 'Pause video' : 'Play video'}
              onClick={togglePlayback}
              type="button"
              style={{
                appearance: 'none',
                border: '1px solid var(--color-border)',
                background: 'var(--color-accent)',
                color: 'var(--color-bg-primary)',
                borderRadius: '999px',
                minWidth: '84px',
                height: '40px',
                cursor: 'pointer',
                fontWeight: 700,
                padding: '0 16px',
              }}
            >
              {isPlaying ? 'Pause' : 'Play'}
            </button>

            <label
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: '10px',
                minWidth: 0,
                flex: '1 1 320px',
              }}
            >
              <span style={{ fontSize: '0.85rem', whiteSpace: 'nowrap' }}>
                {formatTime(currentTime)}
              </span>
              <input
                aria-label="Video progress"
                max={duration || 0}
                min={0}
                onChange={handleProgressChange}
                step={SCRUBBER_STEP}
                type="range"
                value={Math.min(currentTime, duration || 0)}
                style={{
                  width: '100%',
                  accentColor: 'var(--color-accent)',
                  cursor: 'pointer',
                }}
              />
              <span style={{ fontSize: '0.85rem', whiteSpace: 'nowrap' }}>
                {formatTime(duration)}
              </span>
            </label>

            <button
              aria-label={isMuted ? 'Unmute video' : 'Mute video'}
              onClick={toggleMute}
              type="button"
              style={{
                appearance: 'none',
                border: '1px solid var(--color-border)',
                background: 'transparent',
                color: 'var(--color-text-primary)',
                borderRadius: '999px',
                height: '40px',
                padding: '0 14px',
                cursor: 'pointer',
                whiteSpace: 'nowrap',
              }}
            >
              {isMuted ? 'Unmute' : 'Mute'}
            </button>

            <input
              aria-label="Volume"
              max={1}
              min={0}
              onChange={handleVolumeChange}
              step={VOLUME_STEP}
              type="range"
              value={isMuted ? 0 : volume}
              style={{
                width: '96px',
                flex: '0 0 96px',
                accentColor: 'var(--color-accent)',
                cursor: 'pointer',
              }}
            />

            <button
              aria-label={isFullscreen ? 'Exit fullscreen' : 'Enter fullscreen'}
              onClick={() => {
                void toggleFullscreen();
              }}
              type="button"
              style={{
                appearance: 'none',
                border: '1px solid var(--color-border)',
                background: 'transparent',
                color: 'var(--color-text-primary)',
                borderRadius: '999px',
                height: '40px',
                padding: '0 14px',
                cursor: 'pointer',
                whiteSpace: 'nowrap',
              }}
            >
              {isFullscreen ? 'Exit Fullscreen' : 'Fullscreen'}
            </button>
          </div>

          {caption ? (
            <p
              id={captionId}
              style={{
                margin: 0,
                fontSize: '0.95rem',
                lineHeight: 1.6,
                color: 'var(--color-text-primary)',
                opacity: 0.88,
              }}
            >
              {caption}
            </p>
          ) : null}
        </div>
      </div>
    </div>
  );
}
