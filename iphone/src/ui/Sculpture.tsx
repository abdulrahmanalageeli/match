import './sculpture.css';

type SculptureScene = 'identity' | 'intentions' | 'family' | 'shared-life' | 'communication'
  | 'privacy' | 'luna' | 'completion' | 'mutual' | 'agreement' | 'empty';

export function Sculpture({ scene, className = '' }: { scene: SculptureScene; className?: string }) {
  return <img className={`wd-sculpture ${className}`.trim()} data-scene={scene}
    src={`/brand/sculptures/${scene}.webp`} alt="" aria-hidden="true" draggable={false}
    width={690} height={460} decoding="async" />;
}
