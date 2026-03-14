'use client';

import { useState } from 'react';

export interface MediaPost {
  id: string;
  postUrl: string;
  postType: string;
  caption?: string | null;
  thumbnailUrl?: string | null;
  videoUrl?: string | null;
  mediaType?: string | null;
  likesCount: number;
  commentsCount: number;
  sharesCount: number;
  viralScore: number;
}

interface MediaGalleryProps {
  posts: MediaPost[];
  onPostClick: (post: MediaPost) => void;
}

function getScoreBadgeColor(score: number): string {
  if (score > 10) return '#ef4444';
  if (score > 5) return '#f97316';
  if (score > 1) return '#22c55e';
  return '#6b7280';
}

function getTypeBadge(type: string): string {
  switch (type) {
    case 'reel': return '🎬 Reel';
    case 'video': return '📹 Video';
    case 'photo': return '📷 Photo';
    case 'link': return '🔗 Link';
    default: return '📝 Post';
  }
}

function formatCount(n: number): string {
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(1)}M`;
  if (n >= 1_000) return `${(n / 1_000).toFixed(1)}K`;
  return String(n);
}

export default function MediaGallery({ posts, onPostClick }: MediaGalleryProps) {
  const [hoveredId, setHoveredId] = useState<string | null>(null);

  if (!posts.length) {
    return (
      <div style={{
        display: 'flex', flexDirection: 'column', alignItems: 'center',
        justifyContent: 'center', padding: '64px 24px', gap: '12px',
        color: 'var(--color-text-secondary, #9ca3af)',
      }}>
        <svg width="48" height="48" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.5}>
          <path strokeLinecap="round" strokeLinejoin="round" d="M2.25 15.75l5.159-5.159a2.25 2.25 0 013.182 0l5.159 5.159m-1.5-1.5l1.409-1.409a2.25 2.25 0 013.182 0l2.909 2.909M3.75 21h16.5A2.25 2.25 0 0022.5 18.75V5.25A2.25 2.25 0 0020.25 3H3.75A2.25 2.25 0 001.5 5.25v13.5A2.25 2.25 0 003.75 21z" />
        </svg>
        <p style={{ margin: 0, fontSize: '1rem', fontWeight: 500 }}>No posts found</p>
        <p style={{ margin: 0, fontSize: '0.875rem' }}>Add pages and run a scan to see posts here.</p>
      </div>
    );
  }

  return (
    <div style={{
      display: 'grid',
      gridTemplateColumns: 'repeat(auto-fill, minmax(240px, 1fr))',
      gap: '16px',
    }}>
      {posts.map((post) => {
        const isHovered = hoveredId === post.id;
        const scoreColor = getScoreBadgeColor(post.viralScore);

        return (
          <div
            key={post.id}
            onClick={() => onPostClick(post)}
            onMouseEnter={() => setHoveredId(post.id)}
            onMouseLeave={() => setHoveredId(null)}
            style={{
              position: 'relative', cursor: 'pointer', borderRadius: '12px',
              border: '1px solid var(--color-border, #e5e7eb)',
              background: 'var(--color-bg-secondary, #f9fafb)',
              overflow: 'hidden',
              transform: isHovered ? 'scale(1.02)' : 'scale(1)',
              transition: 'transform 0.15s ease, box-shadow 0.15s ease',
              boxShadow: isHovered ? '0 8px 25px rgba(0,0,0,0.12)' : '0 1px 3px rgba(0,0,0,0.06)',
            }}
          >
            {/* Thumbnail */}
            <div style={{
              width: '100%', aspectRatio: '9/16', maxHeight: '320px',
              background: '#1a1a2e', display: 'flex', alignItems: 'center', justifyContent: 'center',
              overflow: 'hidden', position: 'relative',
            }}>
              {post.thumbnailUrl ? (
                <img src={post.thumbnailUrl} alt="" loading="lazy"
                  style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
              ) : (
                <svg width="40" height="40" fill="none" viewBox="0 0 24 24" stroke="#4b5563" strokeWidth={1.5}>
                  <path strokeLinecap="round" strokeLinejoin="round" d="M5.25 5.653c0-.856.917-1.398 1.667-.986l11.54 6.348a1.125 1.125 0 010 1.971l-11.54 6.347a1.125 1.125 0 01-1.667-.985V5.653z" />
                </svg>
              )}

              {/* Type badge */}
              <span style={{
                position: 'absolute', top: '8px', left: '8px', padding: '2px 8px',
                borderRadius: '6px', fontSize: '0.7rem', fontWeight: 600,
                background: 'rgba(0,0,0,0.7)', color: '#fff', backdropFilter: 'blur(4px)',
              }}>
                {getTypeBadge(post.postType)}
              </span>

              {/* Viral score badge */}
              <span style={{
                position: 'absolute', top: '8px', right: '8px', padding: '2px 8px',
                borderRadius: '6px', fontSize: '0.7rem', fontWeight: 700,
                background: scoreColor, color: '#fff',
              }}>
                {post.viralScore.toFixed(2)}
              </span>

              {/* Hover overlay */}
              {isHovered && (
                <div style={{
                  position: 'absolute', inset: 0, background: 'rgba(0,0,0,0.4)',
                  display: 'flex', alignItems: 'center', justifyContent: 'center',
                }}>
                  <span style={{
                    padding: '8px 20px', borderRadius: '8px', fontWeight: 600,
                    background: 'var(--color-accent, #6366f1)', color: '#fff', fontSize: '0.875rem',
                  }}>
                    View →
                  </span>
                </div>
              )}
            </div>

            {/* Engagement bar */}
            <div style={{
              display: 'flex', justifyContent: 'space-around', padding: '10px 12px',
              fontSize: '0.8rem', color: 'var(--color-text-secondary, #6b7280)',
              borderTop: '1px solid var(--color-border, #e5e7eb)',
            }}>
              <span>👍 {formatCount(post.likesCount)}</span>
              <span>💬 {formatCount(post.commentsCount)}</span>
              <span>🔄 {formatCount(post.sharesCount)}</span>
            </div>
          </div>
        );
      })}
    </div>
  );
}
