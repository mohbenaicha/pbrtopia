import { useEffect, useId, useRef, useState, type KeyboardEvent, type ReactNode } from 'react';
import { Icon } from './Icon';
import './HazardStrip.css';

interface NoteProps {
  tone: 'note';
  children: ReactNode;
}

interface TipProps {
  tone: 'tip';
  details: string; // the long text shown when the chevron is open
  children: ReactNode; // the one-line text
}

interface ConfirmProps {
  tone: 'confirm';
  onYes: () => void;
  onNo: () => void;
  yesDisabled?: boolean;
  yesReason?: string; // why Yes is disabled: its tooltip and description
  children: ReactNode;
}

export type HazardStripProps = NoteProps | TipProps | ConfirmProps;

/**
 * Mask-notices R1: the one strip every material-mask notice is drawn with. A warning triangle, the message, then the tone's controls: nothing (note), a chevron
 * that opens the long text (tip), or Yes and No (confirm). It holds no mask logic: it draws what it is given (R2).
 */
export function HazardStrip(props: HazardStripProps): React.JSX.Element {
  const messageId = useId();
  const no = useRef<HTMLButtonElement>(null);
  const [open, setOpen] = useState(false); // a tip's own state: it collapses whenever the tip mounts anew (R18)
  const confirming = props.tone === 'confirm';
  useEffect(() => {
    if (confirming) no.current?.focus(); // R1: the safe answer takes focus
  }, [confirming]);

  const answerNoOnEscape = (event: KeyboardEvent<HTMLElement>): void => {
    if (props.tone !== 'confirm' || event.key !== 'Escape') return;
    event.stopPropagation(); // from inside the strip only: no window listener, so no other Escape handler fires with it
    props.onNo();
  };

  return (
    <div
      className="hazard-strip"
      data-tone={props.tone}
      {...(props.tone === 'confirm' ? { role: 'group', 'aria-labelledby': messageId, 'aria-live': 'polite' as const, onKeyDown: answerNoOnEscape } : {})}
    >
      <span className="hazard-strip__triangle"><Icon name="warning" size={22} /></span>
      <div className="hazard-strip__body">
        <p className="hazard-strip__message" id={messageId}>{props.children}</p>
      </div>
      {props.tone === 'tip' && (
        <button type="button" className="hazard-strip__chevron" aria-label={open ? 'Show less' : 'Show more'} aria-expanded={open} data-open={open ? '' : undefined} onClick={() => setOpen(!open)}>
          <Icon name="chevron-down" size={22} />
        </button>
      )}
      {props.tone === 'confirm' && (
        <div className="hazard-strip__answers">
          <button type="button" className="hazard-strip__answer hazard-strip__answer--yes" disabled={props.yesDisabled === true} aria-description={props.yesDisabled === true ? props.yesReason : undefined} onClick={props.onYes}>Yes</button>
          <button type="button" className="hazard-strip__answer" ref={no} onClick={props.onNo}>No</button>
        </div>
      )}
      {props.tone === 'tip' && open && <p className="hazard-strip__details">{props.details}</p>}
    </div>
  );
}
