import {
  Component, createElement, forwardRef, useEffect, useLayoutEffect, useRef,
  type ButtonHTMLAttributes, type CSSProperties, type HTMLAttributes, type ReactNode, type Ref,
} from 'react';
import { useDevicePreferences, useSystemReducedMotion } from '../settings/preferences';
import { Pressable } from '../ui/Pressable';

// Entrance and press motion run on the browser's Web Animations engine, which
// WebKit composites off the main thread. The curves, durations and resting
// styles match the earlier Reanimated implementation, without loading React
// Native Web and Reanimated into the startup bundle.
const revealEasing = 'cubic-bezier(.22,.78,.28,1)';
const pressEasing = 'cubic-bezier(.25,.46,.45,.94)'; // Easing.out(Easing.quad)
const releaseEasing = 'cubic-bezier(.2,.8,.25,1)';

type Transform = Record<string, number | string>[];
type MotionStyle = Omit<CSSProperties, 'transform'> & { transform?: string | Transform };

function domStyle(style: MotionStyle | undefined): CSSProperties | undefined {
  if (!style) return undefined;
  const { transform, ...rest } = style;
  return {
    ...rest,
    ...(transform === undefined ? {} : {
      transform: typeof transform === 'string' ? transform : transform.map(operation =>
        Object.entries(operation).map(([name, value]) =>
          `${name}(${typeof value === 'number' && name.startsWith('translate') ? `${value}px` : value})`
        ).join(' ')
      ).join(' '),
    }),
  };
}

function assignRef<T>(ref: Ref<T> | undefined, value: T | null) {
  if (typeof ref === 'function') ref(value);
  else if (ref) (ref as { current: T | null }).current = value;
}

const canAnimate = (node: Element | null): node is HTMLElement =>
  !!node && typeof (node as HTMLElement).animate === 'function';

// Decorative motion must not make the underlying page or action unavailable.
class MotionBoundary extends Component<{ children: ReactNode; fallback: ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() { return { failed: true }; }
  render() { return this.state.failed ? this.props.fallback : this.props.children; }
}

type Tag = 'div' | 'span' | 'p' | 'section' | 'article' | 'header' | 'h1' | 'h2' | 'h3';

export type MotionRevealProps = HTMLAttributes<HTMLElement> & {
  as?: Tag;
  delay?: number;
  duration?: number;
  active?: boolean;
  axis?: 'x' | 'y';
  distance?: number;
  fromOpacity?: number;
  fromScale?: number;
};

function useReducedMotion() {
  const { value } = useDevicePreferences();
  const systemReduced = useSystemReducedMotion();
  return value.reducedMotion || systemReduced;
}

/** A semantic DOM element with a one-time entrance. */
function AnimatedMotionReveal({
  as = 'div', delay = 0, duration = 480, active = true,
  axis = 'y', distance = 10, fromOpacity = 0, fromScale = 1, style, ...props
}: MotionRevealProps) {
  const reduced = useReducedMotion();
  const node = useRef<HTMLElement | null>(null);
  const translate = (offset: number) => axis === 'x' ? `translateX(${offset}px)` : `translateY(${offset}px)`;
  // Before paint, so the first frame is already the entrance's starting state.
  useLayoutEffect(() => {
    const element = node.current;
    if (!active || reduced || document.hidden || !canAnimate(element)) return;
    const animation = element.animate([
      { opacity: fromOpacity, transform: `${translate(distance)} scale(${fromScale})` },
      { opacity: 1, transform: `${translate(0)} scale(1)` },
    ], { duration, delay, easing: revealEasing, fill: 'backwards' });
    const visibility = () => { if (document.hidden) animation.finish(); };
    document.addEventListener('visibilitychange', visibility);
    return () => {
      document.removeEventListener('visibilitychange', visibility);
      animation.cancel();
    };
  // Like the shared-value version, a new entrance starts only when these change.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [active, reduced, delay, duration]);
  // The settled inline style matches the previous engine's resting output.
  const resting: CSSProperties = { opacity: 1, transform: `${translate(0)} scale(1)` };
  return createElement(as, {
    ...props, ref: node, 'data-motion-reveal': '', 'data-motion-engine': 'web-animations',
    style: { ...domStyle(style as MotionStyle), ...resting },
  });
}

function RevealFallback({
  as = 'div', delay: _delay, duration: _duration, active: _active,
  axis: _axis, distance: _distance, fromOpacity: _fromOpacity, fromScale: _fromScale, ...props
}: MotionRevealProps) {
  return createElement(as, { ...props, 'data-motion-reveal': '', 'data-motion-engine': 'fallback' });
}

export function MotionReveal(props: MotionRevealProps) {
  return <MotionBoundary fallback={<RevealFallback {...props}/>}><AnimatedMotionReveal {...props}/></MotionBoundary>;
}

/** Native button semantics with separate touch-down and release curves. */
const AnimatedMotionPressButton = forwardRef<HTMLButtonElement, ButtonHTMLAttributes<HTMLButtonElement>>(function AnimatedMotionPressButton({
  disabled, type = 'button', style, onPointerDown, onPointerUp, onPointerCancel,
  onPointerLeave, onKeyDown, onKeyUp, onBlur, ...props
}, ref) {
  const reduced = useReducedMotion();
  const node = useRef<HTMLButtonElement | null>(null);
  const motion = useRef<Animation | null>(null);
  const pressed = useRef(false);
  const stop = () => { motion.current?.cancel(); motion.current = null; pressed.current = false; };
  const press = () => {
    const element = node.current;
    if (disabled || reduced || document.hidden || !canAnimate(element)) return;
    motion.current?.cancel();
    pressed.current = true;
    motion.current = element.animate([{ transform: 'scale(1)' }, { transform: 'scale(.97)' }],
      { duration: 75, easing: pressEasing, fill: 'forwards' });
  };
  const settle = () => {
    const element = node.current;
    if (!pressed.current || !canAnimate(element)) return;
    pressed.current = false;
    if (reduced || disabled || document.hidden) { stop(); return; }
    // Release from wherever the press reached, as the shared value did.
    const from = getComputedStyle(element).transform;
    motion.current?.cancel();
    const release = element.animate([{ transform: from === 'none' ? 'scale(1)' : from }, { transform: 'scale(1)' }],
      { duration: 190, easing: releaseEasing });
    motion.current = release;
    release.onfinish = () => { if (motion.current === release) motion.current = null; };
  };
  useEffect(() => {
    if (reduced || disabled || document.hidden) stop();
    const visibility = () => { if (document.hidden) stop(); };
    document.addEventListener('visibilitychange', visibility);
    return () => document.removeEventListener('visibilitychange', visibility);
  }, [disabled, reduced]);
  useEffect(() => () => motion.current?.cancel(), []);
  return <Pressable {...props} type={type} disabled={disabled}
    ref={element => { node.current = element; assignRef(ref, element); }}
    data-motion-press="" data-motion-engine="web-animations"
    style={{ ...domStyle(style as MotionStyle), transform: 'scale(1)' }}
    onPointerDown={event => {
      onPointerDown?.(event);
      const sharedPress = document.documentElement.hasAttribute('data-wd-native-touch') && event.pointerType !== 'mouse';
      if (!event.defaultPrevented && !sharedPress && event.button === 0) press();
    }}
    onPointerUp={event => { onPointerUp?.(event); settle(); }}
    onPointerCancel={event => { onPointerCancel?.(event); settle(); }}
    onPointerLeave={event => { onPointerLeave?.(event); settle(); }}
    onKeyDown={event => { onKeyDown?.(event); if (!event.defaultPrevented && !event.repeat && (event.key === ' ' || event.key === 'Enter')) press(); }}
    onKeyUp={event => { onKeyUp?.(event); if (event.key === ' ' || event.key === 'Enter') settle(); }}
    onBlur={event => { onBlur?.(event); settle(); }}
  />;
});

export const MotionPressButton = forwardRef<HTMLButtonElement, ButtonHTMLAttributes<HTMLButtonElement>>(function MotionPressButton(props, ref) {
  return <MotionBoundary fallback={<Pressable {...props} ref={ref} data-motion-press="" data-motion-engine="fallback"/>}>
    <AnimatedMotionPressButton {...props} ref={ref}/>
  </MotionBoundary>;
});
