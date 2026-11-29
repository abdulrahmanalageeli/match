import { forwardRef, type ButtonHTMLAttributes } from 'react';
import { feedback, type FeedbackKind } from '../feedback/haptics';

type PressableProps = ButtonHTMLAttributes<HTMLButtonElement> & { haptic?: FeedbackKind };

/** A real button so Space, Enter, VoiceOver, form submission and disabled states stay native. */
export const Pressable = forwardRef<HTMLButtonElement, PressableProps>(function Pressable(
  { type = 'button', haptic, onClick, ...props }, ref,
) {
  return <button {...props} type={type} ref={ref} onClick={event => {
    onClick?.(event);
    if (haptic && !event.defaultPrevented && props['aria-disabled'] !== true && props['aria-disabled'] !== 'true') feedback(haptic);
  }} />;
});
