import { useEffect, useRef, useState } from 'react';
import { ArrowRight, CheckCircle2, ClipboardList, ContactRound, Phone, MessageCircle, Search, AlertCircle, ShieldCheck, Undo2, BookOpen } from 'lucide-react';
import { countStars, useGameStore } from '../../store/gameStore';
import { getMedicationById } from '../../data/medications';
import { Mascot } from '../../components/Mascot';
import { Stars } from '../../components/Rewards';
import { ACTIVE_LEVEL_LIMIT } from '../../data/prescriptions';
import { useSceneMoment } from '../../scene/shiftScene';
import type { ConsequenceResult, Prescription } from '../../types/game.types';
import { PatientIdentityCard } from './PatientIdentityCard';

const routineActions = [
  { id: 'prepare', text: 'Send to the label station', icon: ArrowRight },
  { id: 'verify', text: 'Resolve an identity mismatch', icon: ContactRound },
  { id: 'clarify', text: 'Hold and call the prescriber', icon: Phone },
];

const actionIcons = {
  'accept-rx': ArrowRight,
  'call-doctor': Phone,
  'ask-patient': MessageCircle,
  'refuse-rx': Undo2,
  'check-references': BookOpen,
};

const findings = {
  identity: 'ID mismatch',
  allergy: 'Allergy conflict',
  directions: 'Incomplete directions',
  authorisation: 'Date or signature issue',
  clear: 'No discrepancy',
};

type Finding = keyof typeof findings;

function expectedFinding(rx: Prescription): Finding {
  if (rx.identityMismatch || rx.invalidReason === 'patient-mismatch') return 'identity';
  if (rx.invalidReason === 'allergy-conflict') return 'allergy';
  if (rx.invalidReason === 'incomplete-dosage') return 'directions';
  if (!rx.date || !rx.doctorSignature || rx.invalidReason === 'expired-date') return 'authorisation';
  return 'clear';
}

const recheckHints: Record<Finding, string> = {
  identity: 'Compare the name and each digit of the IC number on both documents.',
  allergy: 'Compare the allergy record with the name of each ordered medicine.',
  directions: 'Read each order separately. Look for the dose, frequency and duration or supply.',
  authorisation: 'Compare the issue date with today and check the signature.',
  clear: 'Look for a detail on the order that conflicts with the patient record or needs clarification.',
};

function PrescriptionDocument({ prescription }: { prescription: Prescription }) {
  const { identityMismatch, patientName, patientIC, doctorName, doctorMCR, doctorSignature, clinicAddress, date, medications, patientAddress, remarks } = prescription;
  const name = identityMismatch?.field === 'name' ? identityMismatch.prescriptionValue : patientName;
  const ic = identityMismatch?.field === 'ic' ? identityMismatch.prescriptionValue : patientIC;

  return (
    <section className="receiving-rx" aria-labelledby="receiving-rx-title">
      <div className="rx-heading">
        <h3 id="receiving-rx-title"><ClipboardList size={19} aria-hidden="true" /> Prescription</h3>
        <div className="rx-issued"><time dateTime={date}>{date || 'Date missing'}</time><span>{doctorSignature ? 'Signed' : 'Unsigned'}</span></div>
      </div>
      <dl className="receiving-rx-identifiers">
        <div><dt>Name</dt><dd>{name}</dd></div>
        <div><dt>IC number</dt><dd>{ic}</dd></div>
      </dl>
      <ul className="receiving-rx-medications" aria-label="Ordered medicines">
        {medications.map((item, index) => {
          const medication = getMedicationById(item.medicationId);
          return (
            <li key={`${item.medicationId}-${index}`}>
              <strong>{medication?.genericName ?? item.medicationId}</strong>
              <div className="rx-instructions">
                <p>{item.dosageInstruction} {item.frequency} {item.specialInstructions}</p>
                <p>Duration / supply <strong>{item.duration || 'Not stated'}</strong></p>
              </div>
            </li>
          );
        })}
      </ul>
      {remarks && <p className="receiving-rx-remarks">Remarks <strong>{remarks}</strong></p>}
      <details className="rx-source-details">
        <summary>Prescriber details</summary>
        <dl className="receiving-rx-metadata">
          <div><dt>Prescriber</dt><dd>{doctorName}{doctorMCR && ` (${doctorMCR})`}</dd></div>
          {clinicAddress && <div><dt>Clinic</dt><dd>{clinicAddress}</dd></div>}
          {patientAddress && <div><dt>Patient address</dt><dd>{patientAddress}</dd></div>}
        </dl>
      </details>
    </section>
  );
}

function routineFeedback(prescription: Prescription, action: string): ConsequenceResult {
  const expected = prescription.identityMismatch ? 'verify' : prescription.isValid ? 'prepare' : 'clarify';
  const isCorrect = action === expected;
  const ready = expected === 'prepare';
  const safetyNote = prescription.patientAllergies.some((allergy) => allergy.toUpperCase() !== 'NKDA')
    ? 'The recorded allergy does not match the medicine ordered in this case.'
    : 'There is no recorded drug allergy in this case.';
  const explanation = ready
    ? `The name and IC match, and the prescription is complete. ${safetyNote}`
    : expected === 'verify'
      ? 'The name or IC differs between the documents. Verify the details before processing the prescription.'
      : 'The prescription needs clarification. Check the prescription fields and contact the prescriber before processing it.';

  return {
    isCorrect,
    shouldSkipRemainingStages: isCorrect && !ready,
    outcome: isCorrect ? ready ? 'Prescription ready for labelling' : 'Prescription placed on hold' : 'Review the patient file',
    patientReaction: '',
    explanation,
  };
}

function ReceivingCase({ prescription }: { prescription: Prescription }) {
  const { currentLevel, currentYear, checks, recordCheck, nextStage, completeLevel, setPrescription, setAllergyConflictDetected } = useGameStore();
  const [result, setResult] = useState<ConsequenceResult | null>(null);
  const [finding, setFinding] = useState<Finding>();
  const [hint, setHint] = useState<Finding>();
  const [selected, setSelected] = useState<string>();
  const feedbackHeading = useRef<HTMLHeadingElement>(null);
  const decisionHeading = useRef<HTMLHeadingElement>(null);
  const resolving = useRef(false);
  const continuing = useRef(false);
  const { scenario } = prescription;
  const expected = expectedFinding(prescription);
  const evidence = prescription.medications.map(({ medicationId, duration }) =>
    `${getMedicationById(medicationId)?.genericName ?? medicationId} (${duration || 'duration missing'})`
  ).join(', ');
  const onHold = result?.isCorrect && result.shouldSkipRemainingStages;
  const nextCaseLabel = currentLevel >= ACTIVE_LEVEL_LIMIT[currentYear] ? 'Finish shift' : 'Call the next patient';
  const allergies = prescription.patientAllergies.filter((allergy) => allergy.trim().toUpperCase() !== 'NKDA');
  const actions = scenario?.options ?? (currentLevel % 2 === 0 ? [routineActions[1], routineActions[2], routineActions[0]] : routineActions);

  useSceneMoment({
    stage: 'receiving',
    stepLabel: result ? 'Feedback' : finding ? 'Step 2 of 2 · Decide' : 'Step 1 of 2 · Review',
    speaker: prescription.patientName,
    speakerRole: 'patient',
    caption: hint ? 'No rush. Take your time.' : result?.patientReaction || (result
      ? result.isCorrect ? 'Thank you. I’ll take a seat.' : 'Is something wrong with my prescription?'
      : finding ? 'Is everything in order?' : 'Hello, I’m here to collect my medication. Here’s my IC.'),
    actionLabel: result ? 'See case feedback' : 'Open patient file',
    gesture: onHold ? 'hold' : hint ? 'consider' : result ? result.isCorrect ? 'nod' : 'consider' : 'talk',
  });

  useEffect(() => {
    if (!result && !finding && !hint) return;
    const heading = result ? feedbackHeading.current : decisionHeading.current;
    heading?.focus({ preventScroll: true });
    heading?.closest(finding ? '.receiving-desk' : 'section')?.scrollIntoView({ block: 'nearest', behavior: 'instant' });
  }, [result, finding, hint]);

  function identify(value: Finding) {
    recordCheck({
      id: 'finding', stage: 'receiving',
      prompt: `The identifiers ${prescription.identityMismatch ? 'differ' : 'match'}. The order is ${prescription.doctorSignature ? 'signed' : 'unsigned'} and dated ${prescription.date || 'unknown'}. Allergy record · ${allergies.join(', ') || 'none'}. Order · ${evidence}. What do you notice?`,
      choices: Object.values(findings), answer: findings[expected], accepted: [findings[expected]], selected: findings[value],
      explanation: expected === 'clear' ? 'The identifiers and directions match, and no ordered medicine conflicts with the recorded allergies.'
        : expected === 'allergy' ? 'The same medicine appears in the allergy record and on the prescription.'
        : expected === 'directions' ? 'An order is missing its own duration or supply.' : recheckHints[expected],
    });
    if (value !== expected) {
      setHint(value === 'clear' ? expected : value);
      return;
    }
    setHint(undefined);
    setFinding(value);
  }

  function choose(action: string) {
    if (resolving.current) return;
    const feedback = scenario ? scenario.consequences[action] : routineFeedback(prescription, action);
    if (!feedback) return;
    const best = scenario?.correctAction ?? (prescription.identityMismatch ? 'verify' : prescription.isValid ? 'prepare' : 'clarify');
    const bestFeedback = scenario ? scenario.consequences[best] : routineFeedback(prescription, best);
    recordCheck({
      id: 'decision', stage: 'receiving',
      prompt: expected === 'allergy' ? 'The order conflicts with a recorded allergy. Which action requests a replacement?'
        : expected === 'directions' ? 'A medicine has no duration on the order. Which action confirms the intended supply?'
        : 'The identifiers match, the directions are complete and there is no recorded allergy conflict. What comes next?',
      choices: actions.map(({ text }) => text),
      selected: actions.find(a => a.id === action)!.text,
      answer: actions.find(a => a.id === best)!.text,
      accepted: actions.filter(({ id }) => (scenario ? scenario.consequences[id] : routineFeedback(prescription, id))?.isCorrect).map(({ text }) => text),
      explanation: bestFeedback.explanation,
    });
    resolving.current = true;
    setSelected(action);
    setResult(feedback);
  }

  function continueCase() {
    if (!result || continuing.current) return;
    if (!result.isCorrect) {
      resolving.current = false;
      setSelected(undefined);
      setResult(null);
      return;
    }
    continuing.current = true;
    if (result.shouldSkipRemainingStages) {
      completeLevel(currentLevel, { status: 'held', reason: result.outcome });
      return;
    }

    if (result.confirmedDurations) {
      const durations = result.confirmedDurations;
      setPrescription({
        ...prescription,
        medications: prescription.medications.map((medication) => durations[medication.medicationId]
          ? { ...medication, duration: durations[medication.medicationId] }
          : medication),
      });
    }
    const hasConflict = prescription.medications.some((item) => {
      const name = getMedicationById(item.medicationId)?.genericName.toLowerCase();
      return name && allergies.some((allergy) => name.includes(allergy.trim().toLowerCase()));
    });
    setAllergyConflictDetected(hasConflict);
    nextStage();
  }

  const documents = (
    <div className="receiving-evidence" data-recheck={hint}>
      <div className="receiving-record">
        <PatientIdentityCard prescription={prescription} />
        <section className="receiving-allergies" aria-label="Recorded drug allergies">
          <h3>Drug allergies</h3>
          <p>{allergies.length ? allergies.join(', ') : 'No known drug allergies'}</p>
        </section>
      </div>
      <PrescriptionDocument prescription={prescription} />
    </div>
  );

  return (
    <div className="container-custom receiving-desk">
      {!finding ? (
        <>
          <header className="receiving-desk-header" tabIndex={-1} data-scene-task>
            <h2>Review the patient file</h2>
            {currentLevel === 1 && <p>Match the name and IC. Check allergies, date, signature and directions.</p>}
          </header>
          {documents}
        </>
      ) : (
        <details className="revisit-file" key={result ? 'feedback' : 'decision'}>
          <summary>View patient file</summary>
          {documents}
        </details>
      )}
      {!finding && (
        <section className="receiving-decision" aria-labelledby="finding-title">
          <h3 id="finding-title" tabIndex={-1} ref={decisionHeading}><Search size={18} aria-hidden="true" /> What do you notice?</h3>
          {hint && <p className="finding-hint" role="status" key={hint}><AlertCircle size={18} aria-hidden="true" />{recheckHints[hint]}</p>}
          <div className="finding-choices">
            {(Object.keys(findings) as Finding[]).map(key =>
              <button key={key} type="button" onClick={() => identify(key)}>{findings[key]}</button>
            )}
          </div>
        </section>
      )}

      {finding && !result && (
        <section className="receiving-decision" aria-labelledby="receiving-decision-title">
          <p className="verified-finding"><CheckCircle2 size={20} aria-hidden="true" />{findings[finding]}</p>
          <h3 id="receiving-decision-title" tabIndex={-1} data-scene-task ref={decisionHeading}>Choose your next action</h3>
          {scenario && !scenario.documentLed && <p>{scenario.situation} {scenario.question}</p>}
          <div className="receiving-actions">
            {actions.map((action) => {
              const Icon = 'icon' in action ? action.icon : actionIcons[action.action];
              return (
                <button key={action.id} type="button" onClick={() => choose(action.id)}>
                  <Icon size={19} aria-hidden="true" />
                  <strong>{action.text}</strong>
                </button>
              );
            })}
          </div>
        </section>
      )}

      {result && (
        <section className="receiving-feedback with-mascot" data-success={result.isCorrect} aria-labelledby="receiving-feedback-title">
          <Mascot mood={result.isCorrect ? 'cheer' : 'thinking'} />
          {result.isCorrect && result.shouldSkipRemainingStages && <Stars earned={countStars(checks)} total={checks.length} size={36} />}
          <h3 ref={feedbackHeading} id="receiving-feedback-title" tabIndex={-1} data-scene-task>
            {result.isCorrect ? <ShieldCheck size={22} aria-hidden="true" /> : <AlertCircle size={22} aria-hidden="true" />}
            {scenario ? (result.isCorrect ? result.shouldSkipRemainingStages ? 'Prescription on hold' : 'Prescription clarified' : 'Pause and review') : result.outcome}
          </h3>
          {scenario && <p>{result.outcome}</p>}
          <p><strong>Why it matters</strong> {result.explanation}</p>
          {!result.isCorrect && <p className="receiving-feedback-choice">You chose “{actions.find(({ id }) => id === selected)?.text}”</p>}
          <button type="button" className="shift-button" onClick={continueCase}>
            {result.isCorrect ? result.shouldSkipRemainingStages ? nextCaseLabel : 'Go to the label station' : 'Review and try again'}
            <ArrowRight size={18} aria-hidden="true" />
          </button>
        </section>
      )}
    </div>
  );
}

export function Receiving() {
  const prescription = useGameStore((state) => state.currentPrescription);
  return prescription ? <ReceivingCase key={prescription.id} prescription={prescription} /> : <p>Loading prescription…</p>;
}
