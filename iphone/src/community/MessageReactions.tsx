import { MotionPressButton } from '../motion/Reanimated';
import type { MessageReaction, ReactionEmoji } from './data';

const choices: { emoji: ReactionEmoji; label: string }[] = [
  { emoji: '❤️', label: 'قلب' }, { emoji: '😂', label: 'ضحك' },
  { emoji: '😮', label: 'دهشة' }, { emoji: '😢', label: 'حزن' },
  { emoji: '🙏', label: 'امتنان' }, { emoji: '👍', label: 'إعجاب' },
];
const count = new Intl.NumberFormat('ar-SA');
const labelOf = (emoji: ReactionEmoji) => choices.find(choice => choice.emoji === emoji)?.label ?? emoji;

/** The tapback bar shown above a held message. */
export function ReactionPicker({ reactions = [], pending, choose }: {
  reactions?: MessageReaction[]; pending: boolean; choose: (reaction: ReactionEmoji | null) => void;
}) {
  const mine = reactions.find(reaction => reaction.mine)?.emoji;
  return <div className="cm-reaction-picker">
    <div className="cm-reaction-options" role="group" aria-label="التفاعل مع الرسالة" aria-busy={pending}>
      {choices.map(({ emoji, label }, index) =>
        <MotionPressButton key={emoji} disabled={pending} style={{ '--cm-pick-index': index } as React.CSSProperties}
          aria-label={`${mine === emoji ? 'إزالة تفاعل' : 'تفاعل'} ${label}`}
          aria-pressed={mine === emoji} onClick={() => choose(mine === emoji ? null : emoji)}>
          <span aria-hidden="true">{emoji}</span>
        </MotionPressButton>)}
    </div>
    <p>{pending ? 'جارٍ حفظ التفاعل…' : mine ? 'اضغط على تفاعلك مرة أخرى لإزالته' : 'اختر تفاعلًا'}</p>
  </div>;
}

/** One tapback badge on the message's inner top corner, holding every reaction on it. */
export function MessageReactions({ reactions, self, name, pending, disabled, open }: {
  reactions?: MessageReaction[]; self: boolean; name: string; pending: boolean; disabled: boolean; open: () => void;
}) {
  if (!reactions?.length) return null;
  const total = reactions.reduce((sum, reaction) => sum + reaction.count, 0);
  const mine = reactions.some(reaction => reaction.mine);
  const spoken = reactions.map(reaction => {
    const who = reaction.mine ? reaction.count > 1 ? `أنت و${name}` : 'أنت' : name;
    return `${labelOf(reaction.emoji)} من ${who}`;
  }).join('، ');
  // Remount on change so the badge pops in again when a reaction is added, swapped or joined.
  const signature = reactions.map(reaction => `${reaction.emoji}${reaction.count}${reaction.mine ? 'm' : ''}`).join('');
  return <div className="cm-message-reactions" data-self={self || undefined} aria-busy={pending}>
    <MotionPressButton key={signature} disabled={disabled} className="cm-reaction-chip" data-mine={mine || undefined}
      aria-label={`${spoken} · خيارات التفاعل`} aria-haspopup="dialog" onClick={open}>
      <span className="cm-reaction-pill" data-heart={reactions.length === 1 && reactions[0].emoji === '❤️' || undefined}
        data-pending={pending || undefined}>
        {reactions.map(reaction => <span key={reaction.emoji} className="cm-reaction-glyph" aria-hidden="true">{reaction.emoji}</span>)}
        {total > 1 && <small aria-hidden="true">{count.format(total)}</small>}
      </span>
    </MotionPressButton>
  </div>;
}
