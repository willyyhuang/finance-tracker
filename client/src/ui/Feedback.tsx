import { useCallback, useRef, useState } from 'react';
import { ExternalLink, Lightbulb } from 'lucide-react';
import { useDismiss } from './useDismiss';

const ISSUES_URL = 'https://github.com/willyyhuang/finance-tracker/issues/new';

export function FeedbackLink() {
  return <a href={ISSUES_URL} target="_blank" rel="noopener noreferrer">Open a GitHub issue</a>;
}

export function FeedbackPopover() {
  const [open, setOpen] = useState(false);
  const container = useRef<HTMLDivElement>(null);

  const close = useCallback(() => setOpen(false), []);
  useDismiss(container, open, close);

  return (
    <div className="feedback" ref={container}>
      <button type="button" className="icon-button bordered feedback-button" aria-label="Feedback" title="Feedback"
        aria-expanded={open} aria-haspopup="dialog" onClick={() => setOpen(!open)}>
        <Lightbulb size={17} />
      </button>
      {open && (
        <div className="feedback-card" role="dialog" aria-label="Feedback">
          <strong>Have an idea?</strong>
          <p>Ask for a feature or report a bug. Issues are public, so leave out money details.</p>
          <a className="button primary" href={ISSUES_URL} target="_blank" rel="noopener noreferrer" onClick={() => setOpen(false)}>
            Open a GitHub issue <ExternalLink size={14} />
          </a>
        </div>
      )}
    </div>
  );
}
