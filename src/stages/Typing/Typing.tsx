import { Fragment, useEffect, useRef, useState } from 'react';
import { ArrowRight, AlertCircle, CheckCircle2, MessageCircle, Printer } from 'lucide-react';
import { useSceneMoment } from '../../scene/shiftScene';
import { useGameStore } from '../../store/gameStore';
import { Mascot } from '../../components/Mascot';
import { getMedicationById } from '../../data/medications';
import { medicalAbbreviations, convertDuration } from '../../data/prescriptions';

type Field = 'quantity' | 'dosageForm' | 'frequency';
type Status = 'editing' | 'printing' | 'queried' | 'held' | 'printed';

const fields: Field[] = ['quantity', 'dosageForm', 'frequency'];
const emptyLabel: Record<Field, string> = { quantity: '', dosageForm: '', frequency: '' };

const prompts: Record<Field, { name: string; question: string; correction: string }> = {
  quantity: {
    name: 'Amount',
    question: 'How much is one dose?',
    correction: 'Check how many tablets, capsules, millilitres or puffs make one dose.',
  },
  dosageForm: {
    name: 'Form',
    question: 'Which dosage form is it?',
    correction: 'Check the dosage form named on the prescription.',
  },
  frequency: {
    name: 'Frequency',
    question: 'How often is it taken?',
    correction: 'Check the frequency abbreviation on the prescription.',
  },
};

const frequencyOptions = [
  { value: 'every morning', abbr: 'om' },
  { value: 'every night', abbr: 'on' },
  { value: 'two times a day', abbr: 'bd' },
  { value: 'three times a day', abbr: 'tds' },
  { value: 'four times a day', abbr: 'qds' },
  { value: 'when necessary', abbr: 'prn' },
];

const dosageFormOptions = ['tablet', 'capsule', 'syrup', 'inhaler', 'topical'];
const isLiquid = (form: string) => form === 'liquid' || form === 'syrup';

export function Typing() {
  const { currentPrescription, recordCheck, nextStage } = useGameStore();
  const [currentMedIndex, setCurrentMedIndex] = useState(0);
  const [label, setLabel] = useState(emptyLabel);
  // The question in focus. Null means every field is filled and the label is ready to check.
  const [step, setStep] = useState<Field | null>('quantity');
  const [status, setStatus] = useState<Status>('editing');
  const [flaggedField, setFlaggedField] = useState<Field | null>(null);
  const [attempts, setAttempts] = useState(0);
  const printTimer = useRef<ReturnType<typeof setTimeout>>();
  const heading = useRef<HTMLHeadingElement>(null);
  const focusKey = `${currentMedIndex}-${step}-${status}`;
  const previousFocusKey = useRef(focusKey);

  useEffect(() => () => clearTimeout(printTimer.current), []);

  useEffect(() => {
    if (previousFocusKey.current === focusKey) return;
    previousFocusKey.current = focusKey;
    heading.current?.focus();
  }, [focusKey]);

  const readyToPrint = step === null && status === 'editing';

  useSceneMoment({
    stage: 'typing',
    stepLabel: currentPrescription && currentPrescription.medications.length > 1
      ? `Medicine ${currentMedIndex + 1} of ${currentPrescription.medications.length}` : undefined,
    speakerRole: 'staff',
    gesture: status === 'printing' ? 'print' : status === 'printed' ? 'printed' : status === 'queried' ? 'consider' : undefined,
    actionLabel: readyToPrint ? 'Print medication label' : 'Back to the label',
    canActFromScene: readyToPrint,
  }, printLabel);

  if (!currentPrescription) return <div>Loading...</div>;

  const order = currentPrescription.medications[currentMedIndex];
  const medication = getMedicationById(order.medicationId);
  if (!medication) return <div>Medication not found</div>;

  const lastMedicine = currentMedIndex === currentPrescription.medications.length - 1;
  const specialInstruction = order.specialInstructions?.trim().toLowerCase() === 'prn'
    ? 'when necessary'
    : order.specialInstructions;
  const expectedAbbrs = order.frequency.split('or').map(part => part.trim());
  const allowedFrequencies = frequencyOptions.filter(({ abbr }) => expectedAbbrs.includes(abbr)).map(({ value }) => value);
  const answer: Record<Field, string> = {
    quantity: String(order.quantity),
    dosageForm: medication.dosageForm,
    frequency: allowedFrequencies[0],
  };
  const duration = order.duration && convertDuration(order.duration);
  const decoding = `“${order.frequency}” means ${answer.frequency}${order.specialInstructions === 'prn' ? ' and “prn” means when necessary' : ''}.`;

  const amountText = (amount: string) => isLiquid(medication.dosageForm) ? `${amount} mL`
    : medication.dosageForm === 'inhaler' ? `${amount} puff${amount === '1' ? '' : 's'}` : amount;
  const amounts = isLiquid(medication.dosageForm) ? [5, 10, 15, 20, 25, 30]
    : medication.dosageForm === 'inhaler' ? [1, 2, 3, 4] : [1, 2, 3, 4, 5];
  const options: Record<Field, { value: string; text: string }[]> = {
    quantity: amounts.map(amount => ({ value: String(amount), text: amountText(String(amount)) })),
    dosageForm: dosageFormOptions.map(value => ({ value, text: value })),
    frequency: frequencyOptions.map(({ value }) => ({ value, text: value })),
  };

  function directions({ quantity, dosageForm, frequency }: Record<Field, string>) {
    const plural = Number(quantity) > 1 ? 's' : '';
    const unit = dosageForm === 'inhaler' ? 'puff' + plural : isLiquid(dosageForm) ? 'mL' : dosageForm + plural;
    return `${quantity} ${unit} ${frequency}${specialInstruction ? ' ' + specialInstruction : ''}`;
  }

  function choose(field: Field, value: string) {
    const next = { ...label, [field]: value };
    setLabel(next);
    if (flaggedField === field) setFlaggedField(null);
    setStep(fields.find(name => !next[name]) ?? null);
  }

  function printLabel() {
    if (!readyToPrint || printTimer.current !== undefined || !medication) return;
    setFlaggedField(null);
    setStatus('printing');

    printTimer.current = setTimeout(() => {
      printTimer.current = undefined;
      const printed = directions(label);
      const correct = directions(answer);
      recordCheck({
        id: 'label-' + medication.id, stage: 'typing',
        prompt: `${medication.genericName} · ${order.dosageInstruction} ${order.frequency}${order.specialInstructions ? ' ' + order.specialInstructions : ''}. Which label matches?`,
        choices: [...new Set([printed, correct])], selected: printed, answer: correct,
        accepted: allowedFrequencies.map(frequency => directions({ ...answer, frequency })),
        explanation: `Compare the amount per dose with the form and strength on the order. ${decoding}`,
      });

      const wrongField = label.quantity !== answer.quantity ? 'quantity'
        : label.dosageForm !== answer.dosageForm ? 'dosageForm'
          : !allowedFrequencies.includes(label.frequency) ? 'frequency' : null;
      if (wrongField) {
        setAttempts(count => count + 1);
        setFlaggedField(wrongField);
        setStatus('queried');
        return;
      }
      setStatus('printed');
    }, 1050);
  }

  function reviewFlagged() {
    setStatus('editing');
    setStep(flaggedField);
  }

  function showAnswer() {
    setLabel(answer);
    setFlaggedField(null);
    setStep(null);
  }

  function proceed() {
    if (lastMedicine) {
      nextStage();
      return;
    }
    setCurrentMedIndex(index => index + 1);
    setLabel(emptyLabel);
    setStep('quantity');
    setStatus('editing');
    setAttempts(0);
  }

  const patientQuestion = flaggedField === 'quantity' ? 'Can you check how much I should take each time?'
    : flaggedField === 'frequency' ? `The label says ${label.frequency}, but I think the doctor said something different.`
      : 'This doesn’t look right to me. Can you check the prescription again?';

  return (
    <div className="container-custom label-desk">
      <h2 className="label-desk-title" tabIndex={-1}>Prepare the label</h2>
      <div className="label-desk-grid" key={currentMedIndex}>
        <div className="label-evidence">
          <section className="label-document" aria-label="Prescription directions">
            <h3>Prescription</h3>
            <p className="label-medicine-name">{medication.genericName}</p>
            {medication.strength && !medication.genericName.includes(medication.strength) && <p>{medication.strength}</p>}
            <p className="label-order">{order.dosageInstruction} {order.frequency} {order.specialInstructions}</p>
            {duration && <p className="label-supply">Duration / supply <strong>{duration}</strong></p>}
          </section>
          <section className="live-label" aria-label="Medication label" data-status={status}>
            <p className="live-label-patient">{currentPrescription.patientName}</p>
            <p><strong>{medication.genericName}</strong></p>
            <p className="live-label-directions">
              {fields.every(field => label[field])
                ? <>{label.dosageForm === 'inhaler' ? 'Inhale' : 'Take'} {directions(label)}</>
                : <>{fields.map(field => (
                  <Fragment key={field}>
                    <span className="label-slot" data-filled={Boolean(label[field])} data-current={step === field}>
                      {label[field] ? field === 'quantity' ? amountText(label.quantity) : label[field] : <span className="sr-only">{prompts[field].name} not chosen</span>}
                    </span>{' '}
                  </Fragment>
                ))}{specialInstruction}</>}
            </p>
            {duration && <p>Duration / supply · {duration}</p>}
            {status === 'printed' && <span className="label-stamp" aria-hidden="true"><CheckCircle2 size={17} /> Checked</span>}
          </section>
        </div>

        <div className="label-task">
          {(status === 'editing' || status === 'printing') && (
            <ol className="label-steps" aria-label="Label details">
              {fields.map(field => (
                <li key={field}>
                  <button type="button" aria-current={step === field ? 'step' : undefined} data-flagged={flaggedField === field}
                    disabled={status === 'printing' || (!label[field] && step !== field)} onClick={() => setStep(field)}>
                    <span>{prompts[field].name}</span>
                    <strong>{label[field] ? field === 'quantity' ? amountText(label.quantity) : label[field] : '–'}</strong>
                  </button>
                </li>
              ))}
            </ol>
          )}

          {status === 'editing' && step && (
            <section className="label-question" key={step} aria-labelledby="label-question">
              <h3 id="label-question" ref={heading} tabIndex={-1} data-scene-task>{prompts[step].question}</h3>
              {flaggedField === step && (
                <p className="finding-hint"><AlertCircle size={18} aria-hidden="true" />{prompts[step].correction}</p>
              )}
              <div className="label-options">
                {options[step].map(({ value, text }) => (
                  <button key={value} type="button" aria-pressed={label[step] === value} onClick={() => choose(step, value)}>{text}</button>
                ))}
              </div>
              {step === 'frequency' ? (
                <details className="label-reference">
                  <summary>Abbreviation guide</summary>
                  <dl>
                    {Object.entries(medicalAbbreviations).slice(0, 8).map(([abbreviation, meaning]) => (
                      <div key={abbreviation}><dt>{abbreviation}</dt><dd>{meaning}</dd></div>
                    ))}
                  </dl>
                </details>
              ) : (
                <details className="label-reference">
                  <summary>Show a hint</summary>
                  <p>{step === 'dosageForm' ? 'The form follows the medicine name on the prescription.'
                    : medication.dosageForm === 'inhaler' ? 'Look for the number of puffs in the directions.'
                      : isLiquid(medication.dosageForm) ? 'Look for the number of millilitres in the directions.'
                        : 'Compare the prescribed dose with the strength of one tablet or capsule.'}</p>
                </details>
              )}
              {attempts >= 3 && <button type="button" className="label-autofill" onClick={showAnswer}>Show the correct label settings</button>}
            </section>
          )}

          {(readyToPrint || status === 'printing') && (
            <section className="label-question" aria-labelledby="label-check">
              <h3 id="label-check" ref={heading} tabIndex={-1} data-scene-task>Does the label match?</h3>
              <p>Read it against the prescription once more. Select a detail above to change it.</p>
              <button type="button" className="shift-button label-print" onClick={printLabel} disabled={status === 'printing'}>
                <Printer size={20} aria-hidden="true" /> {status === 'printing' ? 'Printing…' : 'Print label'}
              </button>
            </section>
          )}

          {status === 'queried' && (
            <section className="label-question" aria-label="The patient asks about the label">
              <div className="patient-dialogue">
                <span className="conversation-avatar"><MessageCircle size={21} aria-hidden="true" /></span>
                <div className="conversation-bubble">
                  <p>{currentPrescription.patientName}</p>
                  <h3 ref={heading} tabIndex={-1} data-scene-task>{patientQuestion}</h3>
                </div>
              </div>
              <div className="reply-list">
                <p className="conversation-label">Choose your reply</p>
                <button type="button" className="conversation-reply" onClick={reviewFlagged}>“Let me check the prescription for you.”</button>
                <button type="button" className="conversation-reply" onClick={() => setStatus('held')}>“I’m sure the label is correct.”</button>
              </div>
            </section>
          )}

          {(status === 'held' || status === 'printed') && (
            <div className="reply-feedback" data-success={status === 'printed'}>
              <section className="preceptor-note with-mascot">
                <Mascot mood={status === 'printed' ? 'cheer' : 'thinking'} />
                <h3 ref={heading} tabIndex={-1} data-scene-task>
                  {status === 'printed' ? <CheckCircle2 size={20} aria-hidden="true" /> : <AlertCircle size={20} aria-hidden="true" />}
                  {status === 'printed' ? 'The label matches' : 'Pause and check'}
                </h3>
                <p>{status === 'printed' ? decoding : 'This label could lead to a dosing error. When a patient questions the directions, go back to the prescription.'}</p>
              </section>
              <button type="button" className="shift-button" onClick={status === 'printed' ? proceed : reviewFlagged}>
                {status === 'held' ? 'Review the label' : lastMedicine ? 'Go to the shelves' : 'Label the next medicine'}
                <ArrowRight size={18} aria-hidden="true" />
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
