import { ArrowLeft, Check, RotateCcw, ShieldCheck, Star } from 'lucide-react';
import { motion } from 'framer-motion';
import { useEffect, useRef } from 'react';
import { countStars, isRight, useGameStore } from '../store/gameStore';
import { PharmacyArt, stations } from '../components/PharmacyScene';
import { Confetti, Stars } from '../components/Rewards';
import { PracticeReview } from '../components/PracticeReview';

interface SuccessScreenProps {
  onBackToHome: () => void;
  onPlayAgain: () => void;
}

export function SuccessScreen({ onBackToHome, onPlayAgain }: SuccessScreenProps) {
  const { currentYear, caseResults } = useGameStore();
  const heading = useRef<HTMLHeadingElement>(null);
  const checks = caseResults.flatMap(result => result.checks);

  useEffect(() => {
    window.scrollTo(0, 0);
    heading.current?.focus({ preventScroll: true });
  }, []);

  return (
    <main className="shift-selection">
      <div className="selection-scene">
        <Confetti />
        <PharmacyArt />
        <div className="selection-title">
          <p className="scene-kicker">Year {currentYear} · Pharmacy placement</p>
          <h1 ref={heading} tabIndex={-1}>Shift complete</h1>
          <p className="shift-completion-count">{caseResults.length} patient cases completed</p>
          <p className="stars-total"><Star size={34} aria-hidden="true" /> {countStars(checks)} of {checks.length} stars</p>
        </div>
      </div>
      <motion.div className="shift-debrief" initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }}>
        <section className="shift-summary" aria-labelledby="shift-summary-title">
          <h2 id="shift-summary-title">Your shift results</h2>
          <p className="star-rule">One star for each decision you got right first time.</p>
          <PracticeReview cases={caseResults} />
          <div className="shift-summary-actions">
            <button type="button" className="shift-button" onClick={onPlayAgain}>
              <RotateCcw size={18} aria-hidden="true" /> Play again
            </button>
            <button type="button" className="shift-summary-back" onClick={onBackToHome}>
              <ArrowLeft size={18} aria-hidden="true" /> Back to the lobby
            </button>
          </div>
        </section>
        <section className="shift-case-review" aria-labelledby="shift-case-review-title">
          <h2 id="shift-case-review-title">Patient case review</h2>
          <ol>
            {caseResults.map((result) => {
              const StatusIcon = result.status === 'held' ? ShieldCheck : Check;
              const missed = result.checks.filter(check => !isRight(check));
              const decision = result.checks.find(check => check.id === 'decision');
              return (
                <li key={result.chapterNumber}>
                  <span className="case-review-icon" data-held={result.status === 'held'}><StatusIcon size={19} aria-hidden="true" /></span>
                  <div>
                    <h3>Case {result.chapterNumber} <span aria-hidden="true">·</span> {result.patientName}</h3>
                    <p className="case-review-outcome">{result.status === 'held' ? 'Prescription placed on hold' : 'Medicines handed over'}</p>
                    <details>
                      <summary>{missed.length ? `Review your choices (${missed.length})` : 'Review the safety decision'}</summary>
                      {result.status === 'held' && <p>{result.reason}</p>}
                      {decision && !missed.includes(decision) && <p>{decision.explanation}</p>}
                      {missed.map(check => (
                        <div className="review-entry" key={check.id}>
                          <strong>{stations[check.stage].name}</strong>
                          <p>{check.prompt}</p>
                          <p>First choice · {check.selected}</p>
                          <p>Best choice · <strong>{check.answer}</strong></p>
                          <p>{check.explanation}</p>
                        </div>
                      ))}
                    </details>
                  </div>
                  <div className="case-review-result">
                    <Stars earned={countStars(result.checks)} total={result.checks.length} size={22} />
                    <span className="case-review-score">{countStars(result.checks)} of {result.checks.length}</span>
                  </div>
                </li>
              );
            })}
          </ol>
        </section>
      </motion.div>
    </main>
  );
}
