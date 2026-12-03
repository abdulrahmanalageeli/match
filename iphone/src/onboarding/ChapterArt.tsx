import './ChapterArt.css';
import type { ReactNode } from 'react';

export type ChapterArtName =
  | 'family-women' | 'family-men' | 'residence' | 'status' | 'work-woman' | 'work-man' | 'bio'
  | 'story' | 'priorities' | 'introduction' | 'completion' | 'formal-step' | 'submitted';

/**
 * A painted scene that opens a step in place of the small emblem. Decorative only:
 * it steps aside while the keyboard is open. Steps whose answers already fill a small
 * iPhone pass `fallback` (the emblem), which takes the scene's place there instead.
 */
export function ChapterArt({ name, compact, fallback }: { name: ChapterArtName; compact?: boolean; fallback?: ReactNode }) {
  const base = `/brand/registration/art/${name}`;
  return <>
    <figure className="wd-chapter-art" data-art={name} data-compact={compact || undefined} data-tall-only={fallback ? '' : undefined} aria-hidden="true">
      <img src={`${base}-720.webp`} srcSet={`${base}-720.webp 720w, ${base}-1200.webp 1200w`} sizes="(max-width: 430px) 100vw, 430px"
        alt="" width={1200} height={522} decoding="async" draggable={false}/>
    </figure>
    {fallback && <span className="wd-chapter-art-fallback">{fallback}</span>}
  </>;
}
