import { useEffect, useRef, useState } from 'react';
import { ArrowRight, CheckCircle2, RefreshCw } from 'lucide-react';
import type { CaseResult } from '../store/gameStore';
import { stations } from './PharmacyScene';
import { Modal } from './Modal';

const workflow = Object.keys(stations) as (keyof typeof stations)[];

export function PracticeReview({ cases }: { cases: CaseResult[] }) {
  const checks = cases.flatMap(({ checks, chapterNumber }) =>
    checks.map(check => ({ ...check, chapterNumber })));
  const missed = checks.filter(check => check.selected !== check.answer);
  const deck = missed.length ? missed : checks.filter(check => check.id === 'decision');
  const [index, setIndex] = useState<number>();
  const [selection, setSelection] = useState<string>();
  const [correct, setCorrect] = useState(0);
  const prompt = useRef<HTMLHeadingElement>(null);
  const feedback = useRef<HTMLHeadingElement>(null);
  const card = index === undefined ? undefined : deck[index];

  useEffect(() => {
    if (index !== undefined) (selection ? feedback : prompt).current?.focus();
  }, [index, selection]);

  if (!deck.length) return null;
  function begin() {
    setIndex(0);
    setCorrect(0);
    setSelection(undefined);
  }

  function choose(option: string) {
    if (!card || selection) return;
    setSelection(option);
    if (option === card.answer) setCorrect(count => count + 1);
  }

  const offset = card ? (card.chapterNumber + (index ?? 0) + 1) % card.choices.length : 0;

  return (
    <div className="practice-summary">
      <h3>First attempts by station</h3>
      <ul className="station-results">
        {workflow.map(stage => {
          const attempts = checks.filter(check => check.stage === stage);
          if (!attempts.length) return null;
          const matched = attempts.filter(check => check.selected === check.answer).length;
          return (
            <li key={stage}>
              <span>{stations[stage].name}</span>
              <span className="station-meter" aria-hidden="true"><span style={{ width: `${matched / attempts.length * 100}%` }} /></span>
              <strong>{matched} / {attempts.length}</strong>
            </li>
          );
        })}
      </ul>
      <p>{missed.length
        ? `${checks.length - missed.length} of ${checks.length} matched the preferred answer. Practise the rest without changing your score.`
        : 'Every first choice matched the preferred answer. Try the key decisions again without points.'}</p>
      <button type="button" className="practice-start" onClick={begin}>
        <RefreshCw size={17} aria-hidden="true" /> {missed.length ? `Practise again (${missed.length})` : 'Practise key decisions'}
      </button>
      <Modal isOpen={index !== undefined} onClose={() => setIndex(undefined)} title="Practice round">
        {card && index !== undefined ? (
          <div className="practice-card" key={index}>
            <p className="scene-kicker">Case {card.chapterNumber} · {stations[card.stage].name} · {index + 1} of {deck.length}</p>
            <h3 ref={prompt} tabIndex={-1}>{card.prompt}</h3>
            {!selection ? (
              <div className="reply-list">
                {[...card.choices.slice(offset), ...card.choices.slice(0, offset)].map(choice =>
                  <button type="button" key={choice} className="conversation-reply" onClick={() => choose(choice)}>{choice}</button>
                )}
              </div>
            ) : (
              <div className="reply-feedback" data-success={selection === card.answer}>
                <section className="preceptor-note">
                  <h3 ref={feedback} tabIndex={-1}>{selection === card.answer ? 'That’s right' : 'Review the evidence'}</h3>
                  <p><strong>{card.answer}</strong></p>
                  <p>{card.explanation}</p>
                </section>
                <button className="shift-button" type="button" onClick={() => {
                  setSelection(undefined);
                  setIndex(index + 1);
                }}>{index + 1 < deck.length ? 'Next decision' : 'See practice results'} <ArrowRight size={17} aria-hidden="true" /></button>
              </div>
            )}
          </div>
        ) : (
          <div className="practice-card">
            <CheckCircle2 className="completion-mark" size={40} aria-hidden="true" />
            <h3 tabIndex={-1} ref={prompt}>{correct} of {deck.length} correct in practice</h3>
            <p>Your original shift results are unchanged.</p>
            <button type="button" className="shift-button" onClick={() => setIndex(undefined)}>Back to results</button>
          </div>
        )}
      </Modal>
    </div>
  );
}
