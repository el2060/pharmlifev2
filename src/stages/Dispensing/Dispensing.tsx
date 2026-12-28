import { useSceneMoment } from '../../scene/shiftScene';
import { useEffect, useRef, useState } from 'react';

import { ArrowRight, CheckCircle2, ContactRound, MessageCircle, RotateCcw, ShoppingBag, AlertCircle } from 'lucide-react';
import { useGameStore } from '../../store/gameStore';
import { getMedicationById } from '../../data/medications';
import { getQuestionsByMedicationId } from '../../data/questions';
import { CounselingQuestion } from '../../types/game.types';
import { ACTIVE_LEVEL_LIMIT } from '../../data/prescriptions';

function patientQuestion(question: CounselingQuestion) {
  return question.question
    .replace('How should the patient', 'How should I')
    .replace('What important warning should you give?', 'What should I watch out for?');
}

export function Dispensing() {
  const { currentPrescription, score, recordCheck, addScore, addRxPoints, completeLevel, currentYear, currentLevel } = useGameStore();
  const isLastLevel = currentLevel >= ACTIVE_LEVEL_LIMIT[currentYear];
  const [counselingStarted, setCounselingStarted] = useState(false);
  const [counselingComplete, setCounselingComplete] = useState(false);

  const [isConversing, setIsConversing] = useState(false);
  const [currentQuestions, setCurrentQuestions] = useState<CounselingQuestion[]>([]);
  const [currentQuestionIndex, setCurrentQuestionIndex] = useState(0);
  const [selectedAnswer, setSelectedAnswer] = useState<number | null>(null);
  const [retry, setRetry] = useState(0);
  const question = currentQuestions[currentQuestionIndex];
  const showFeedback = selectedAnswer !== null;
  const isAnswerCorrect = showFeedback && question?.correctAnswer === selectedAnswer;
  const [correctReplies, setCorrectReplies] = useState(0);

  const conversationHeading = useRef<HTMLHeadingElement>(null);
  const feedbackHeading = useRef<HTMLHeadingElement>(null);
  const summaryHeading = useRef<HTMLHeadingElement>(null);
  const handoverButton = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (counselingComplete) summaryHeading.current?.focus();
    else if (isConversing) {
      const target = showFeedback ? feedbackHeading.current : conversationHeading.current;
      target?.focus({ preventScroll: true });
      target?.closest('.counter-conversation')?.scrollIntoView({ block: 'nearest' });
    }
    else if (counselingStarted) handoverButton.current?.focus();
  }, [isConversing, currentQuestionIndex, showFeedback, counselingStarted, counselingComplete]);

  useSceneMoment({
    stage: 'dispensing',
    speaker: currentPrescription?.patientName,
    caption: counselingComplete ? 'Thank you for explaining my medication.'
      : counselingStarted ? 'Thank you. I’m ready to collect my medication.'
        : showFeedback ? isAnswerCorrect ? 'Thanks, that helps.' : 'Could you explain that again?'
          : isConversing ? undefined
          : 'Hello, I’m here to collect my medication.',
    actionLabel: counselingComplete ? 'View handover summary'
      : counselingStarted ? 'Hand over medication'
        : showFeedback ? 'Review counselling feedback'
        : isConversing ? 'View patient question' : 'Start counselling',
    canActFromScene: !counselingComplete && !isConversing,
    gesture: counselingComplete ? 'handover'
      : showFeedback ? isAnswerCorrect ? 'nod' : 'consider'
        : 'talk',
  }, handleSceneInteraction);

  function handleSceneInteraction() {
    if (!counselingComplete && !isConversing) handoverButton.current?.click();
  }


  if (!currentPrescription) {
    return <div>Loading...</div>;
  }

  const questionOrder = currentPrescription.medications.find(order => order.medicationId === question?.medicationId);
  const replies = question?.options.map((option, index) => ({ option, index })) ?? [];
  const replyOffset = replies.length ? (currentLevel + currentQuestionIndex + retry) % replies.length : 0;
  const visibleReplies = [...replies.slice(replyOffset), ...replies.slice(0, replyOffset)];

  const handleStartCounseling = () => {
    // Collect all questions for the prescribed medications
    const allQuestions: CounselingQuestion[] = [];
    currentPrescription.medications.forEach((med) => {
      const questions = getQuestionsByMedicationId(med.medicationId);
      allQuestions.push(...questions);
    });

    if (allQuestions.length > 0) {
      setCurrentQuestions(allQuestions);
      setCurrentQuestionIndex(0);
      setIsConversing(true);
    } else {
      // If no questions, skip straight to complete
      setCounselingStarted(true);
    }
  };

  const handleAnswerSelect = (index: number) => {
    if (showFeedback) return;

    setSelectedAnswer(index);
    recordCheck({
      id: question.id, stage: 'dispensing',
      prompt: `${getMedicationById(question.medicationId)?.genericName} · ${patientQuestion(question)}`,
      choices: question.options, selected: question.options[index],
      answer: question.options[question.correctAnswer], explanation: question.explanation,
    });
    if (!retry && question.correctAnswer === index) {
      setCorrectReplies(count => count + 1);
      addScore(5);
    }
  };

  const handleNextQuestion = () => {
    setSelectedAnswer(null);
    if (!isAnswerCorrect) {
      setRetry(value => value + 1);
      return;
    }
    setRetry(0);

    if (currentQuestionIndex < currentQuestions.length - 1) {
      setCurrentQuestionIndex((prev) => prev + 1);
    } else {
      // Finished all questions
      setIsConversing(false);
      setCounselingStarted(true);
    }
  };

  const handleCounselingComplete = () => {
    // Award points for successful handover and counseling
    addScore(40);
    addRxPoints(15);
    setCounselingComplete(true);
  };

  const handleComplete = () => {
    completeLevel(currentLevel, { status: 'dispensed', correctReplies, totalReplies: currentQuestions.length });
  };

  return (
    <div className="container-custom counselling-desk">
      {!counselingComplete && !isConversing && (
        <div className="collection-desk">
          <header className="label-desk-heading">
            <div>
              <h2>{counselingStarted ? 'Ready to hand over' : 'Counsel the patient'}</h2>
              <p>{counselingStarted ? 'Check the patient and the contents of the bag one last time.' : 'Answer each question in language the patient can use.'}</p>
            </div>
          </header>
          <section className="handover-file">
            <h3><ContactRound size={21} aria-hidden="true" />{currentPrescription.patientName}</h3>
            <p>IC number · {currentPrescription.patientIC}</p>
            <ul>
              {currentPrescription.medications.map(({ medicationId }) => {
                const medication = getMedicationById(medicationId);
                return (
                  <li key={medicationId}>
                    <ShoppingBag size={18} aria-hidden="true" />
                    {medication?.genericName}
                    {medication?.strength && !medication.genericName.includes(medication.strength) && ' · ' + medication.strength}
                  </li>
                );
              })}
            </ul>
          </section>
          {!counselingStarted && <details className="label-reference">
            <summary>Counselling checklist</summary>
            <p>Review what each medicine is for, how to use it, storage and important warnings.</p>
          </details>}
          <button type="button" ref={handoverButton} data-scene-task className="shift-button collection-action"
            onClick={counselingStarted ? handleCounselingComplete : handleStartCounseling}>
            {counselingStarted ? 'Hand over medication' : 'Start counselling'}
            <ArrowRight size={18} aria-hidden="true" />
          </button>
        </div>
      )}

      {counselingComplete && (
        <section className="handover-complete">
          <CheckCircle2 className="completion-mark" size={52} aria-hidden="true" />
          <h2 ref={summaryHeading} data-scene-task tabIndex={-1}>Medicines handed over</h2>
          <p>{currentPrescription.patientName} · {score} case points</p>
          {currentQuestions.length > 0 && (
            <div className="handover-file">
              <h3>{correctReplies} of {currentQuestions.length} replies correct on the first try</h3>
              <p>{correctReplies === currentQuestions.length ? 'You answered every question without a prompt.' : 'You corrected the missed replies before handover. Practise them again in your shift review.'}</p>
            </div>
          )}
          <p className="points-receipt">Handover bonus included · +40 case points · +15 Rx points</p>
          <button type="button" onClick={handleComplete} className="shift-button">
            {isLastLevel ? 'Finish shift' : 'Call the next patient'} <ArrowRight size={18} aria-hidden="true" />
          </button>
        </section>
      )}

      {isConversing && question && (
        <section className="counter-conversation" aria-label="Patient counselling">
          <div className="conversation-progress">
            <span>Question {currentQuestionIndex + 1} of {currentQuestions.length}</span>
            <div className="question-track" aria-hidden="true">
              {currentQuestions.map((q, i) => (
                <span key={q.id} data-state={i < currentQuestionIndex || (i === currentQuestionIndex && isAnswerCorrect) ? 'done' : i === currentQuestionIndex ? 'current' : undefined} />
              ))}
            </div>
          </div>
          <div className="patient-dialogue" key={question.id}>
            <span className="conversation-avatar"><MessageCircle size={21} aria-hidden="true" /></span>
            <div className="conversation-bubble">
              <p>{getMedicationById(question.medicationId)?.genericName}</p>
              <h2 ref={conversationHeading} data-scene-task={showFeedback ? undefined : true} tabIndex={-1}>{patientQuestion(question)}</h2>
            </div>
          </div>
          {!showFeedback && questionOrder && (
            <details className="label-reference conversation-reference">
              <summary>Check the prescription</summary>
              <p>{questionOrder.dosageInstruction} {questionOrder.frequency} {questionOrder.specialInstructions}{questionOrder.duration ? ` × ${questionOrder.duration}` : ''}</p>
            </details>
          )}
          {showFeedback ? (
            <div className="reply-feedback" data-success={isAnswerCorrect}>
              <p className="chosen-reply">You said “{question.options[selectedAnswer]}”</p>
              <section className="preceptor-note">
                <h3 ref={feedbackHeading} data-scene-task tabIndex={-1}>
                  {isAnswerCorrect ? <CheckCircle2 size={20} aria-hidden="true" /> : <AlertCircle size={20} aria-hidden="true" />}
                  {isAnswerCorrect ? retry ? 'Correction made' : 'Clear explanation · +5' : 'Try another explanation'}
                </h3>
                <p>{question.explanation}</p>
              </section>
              <button type="button" className="shift-button" onClick={handleNextQuestion}>
                {isAnswerCorrect ? currentQuestionIndex < currentQuestions.length - 1 ? 'Next question' : 'Finish counselling' : 'Reply again'}
                {isAnswerCorrect ? <ArrowRight size={18} aria-hidden="true" /> : <RotateCcw size={17} aria-hidden="true" />}
              </button>
            </div>
          ) : (
            <div className="reply-list" key={question.id + '-' + retry}>
              <p className="conversation-label">{retry ? 'Explain it again to the patient' : 'Choose your reply'}</p>
              {visibleReplies.map(({ option, index }) => (
                <button key={index} type="button" className="conversation-reply" onClick={() => handleAnswerSelect(index)}>{option}</button>
              ))}
            </div>
          )}
        </section>
      )}
    </div>
  );
}
