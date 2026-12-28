import { useSceneMoment } from '../../scene/shiftScene';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { motion } from 'framer-motion';
import { AlertCircle, ArrowRight, Package, CheckCircle, CheckCircle2, XCircle, ShoppingCart, X, Plus } from 'lucide-react';
import { useGameStore } from '../../store/gameStore';
import { getMedicationById, getMedicationsByCategory } from '../../data/medications';
import { Medication } from '../../types/game.types';

export const Picking: React.FC = () => {
  const { currentPrescription, allergyConflictDetected, recordCheck, addScore, addRxPoints, nextStage } = useGameStore();
  const [selectedMedications, setSelectedMedications] = useState<string[]>([]);
  const [checks, setChecks] = useState(0);
  // What the last check found. It stays on screen while the learner corrects the basket.
  const [feedback, setFeedback] = useState<{ wrong: string[]; missing: number; allergic: string[] }>();
  const [edited, setEdited] = useState(false);
  const isCorrect = feedback !== undefined && !feedback.wrong.length && !feedback.missing;
  const feedbackHeading = useRef<HTMLHeadingElement>(null);

  useEffect(() => {
    if (!checks) return;
    feedbackHeading.current?.focus({ preventScroll: true });
    feedbackHeading.current?.closest('.reply-feedback')?.scrollIntoView({ block: 'nearest' });
  }, [checks]);

  const requiredMedIds = currentPrescription?.medications.map((item) => item.medicationId) ?? [];
  const mismatchedMeds = selectedMedications.filter((id) => !requiredMedIds.includes(id));
  const missingCount = requiredMedIds.filter((id) => !selectedMedications.includes(id)).length;
  const description = (id: string) => {
    const med = getMedicationById(id);
    if (!med) return id;
    return [med.genericName, !med.genericName.includes(med.strength) && med.strength].filter(Boolean).join(' · ');
  };
  const allergicMeds = mismatchedMeds.filter(id => currentPrescription?.patientAllergies.some(allergy =>
    allergy.trim() && allergy !== 'NKDA' && description(id).toLowerCase().includes(allergy.toLowerCase())
  ));
  const availableMedicationsByCategory = useMemo(() => {
    const requiredMeds = currentPrescription?.medications.flatMap(({ medicationId }) => {
      const medication = getMedicationById(medicationId);
      return medication ? [medication] : [];
    }) ?? [];
    const categories = [...new Set(requiredMeds.map(({ category }) => category))];
    const available: Record<string, Medication[]> = {};
    for (const category of categories) {
      available[category] = getMedicationsByCategory(category).sort((a, b) => a.genericName.localeCompare(b.genericName));
    }
    return available;
  }, [currentPrescription]);

  const sceneProducts = useMemo(() => allergyConflictDetected ? [] : Object.values(availableMedicationsByCategory).flat().map((med) => ({
    id: med.id,
    name: med.genericName,
    strength: med.strength,
    selected: selectedMedications.includes(med.id),
  })), [allergyConflictDetected, availableMedicationsByCategory, selectedMedications]);

  function handleSelectMedication(medId: string) {
    if (isCorrect) return;
    setEdited(true);
    setSelectedMedications((items) => items.includes(medId)
      ? items.filter((id) => id !== medId)
      : [...items, medId]);
  }


  useSceneMoment({
    stage: 'picking',
    actionLabel: 'Open picking workstation',
    gesture: isCorrect ? 'basket-match' : feedback && !edited ? 'basket-review' : 'pack',
    products: sceneProducts,
  }, undefined, handleSelectMedication);


  if (!currentPrescription) {
    return <div>Loading...</div>;
  }

  // Block if allergy conflict was detected in Receiving stage
  if (allergyConflictDetected) {
    return (
      <div className="container-custom mx-auto p-3 sm:p-4 max-w-4xl">
        <motion.div
          initial={{ opacity: 0, scale: 0.9 }}
          animate={{ opacity: 1, scale: 1 }}
          className="game-screen p-6 sm:p-8 text-center"
        >
          <XCircle size={80} className="text-poke-red mx-auto mb-4" fill="currentColor" />
          <h2 className="text-2xl sm:text-3xl font-bold text-poke-red mb-4 font-pixel">
            CANNOT PROCEED
          </h2>
          <p className="text-lg font-medium text-white mb-6">
            ⚠️ ALLERGY CONFLICT DETECTED
          </p>
          <div className="bg-red-900 border-4 border-red-600 p-6 rounded mb-6 text-left">
            <p className="text-white text-base font-medium">
              The patient has a documented allergy to one of the prescribed medications.
              You must contact the prescribing doctor to request an alternative medication before proceeding.
            </p>
            <p className="text-yellow-300 font-bold text-base mt-4">
              This is a critical safety issue. Never dispense medications that contradict patient allergies.
            </p>
          </div>
          <p className="text-white text-sm font-medium">
            Use Restart shift to review the prescription from the beginning.
          </p>
        </motion.div>
      </div>
    );
  }

  const handleSubmit = () => {
    // Check if selected medications match required medications
    const correct =
      selectedMedications.length === requiredMedIds.length &&
      requiredMedIds.every((id) => selectedMedications.includes(id));

    const answer = requiredMedIds.map(description).sort().join(', ');
    const selected = selectedMedications.map(description).sort().join(', ');
    recordCheck({
      id: 'basket', stage: 'picking',
      prompt: `Match this order to a basket — ${requiredMedIds.map(description).join(', ')}.`,
      choices: [...new Set([answer, selected])], selected, answer,
      explanation: allergicMeds.length
        ? 'One of the selected medicines also appears in the allergy record. Compare the allergy list with each carton.'
        : 'Match each carton by medicine, strength and form. Check for extra items as well as missing ones.',
    });
    setFeedback({ wrong: mismatchedMeds, missing: missingCount, allergic: allergicMeds });
    setEdited(false);
    setChecks(count => count + 1);

    if (correct) {
      addScore(70);
      addRxPoints(30);
    }
  };

  return (
    <div className="picking-desk">
      <header className="label-desk-heading" tabIndex={-1} data-scene-task>
        <div>
          <h2>Pick the medicines</h2>
          <p>Select each matching carton on the shelf.</p>
        </div>
      </header>

      <section className="picking-reference" aria-labelledby="picking-prescription">
        <h3 id="picking-prescription">Prescription</h3>
        <ul>
          {currentPrescription.medications.map((order, index) => {
            const medication = getMedicationById(order.medicationId);
            const name = medication?.genericName ?? order.medicationId;
            return (
              <li key={index}>
                <strong>{name}</strong>
                {medication?.strength && !name.includes(medication.strength) && <> · {medication.strength}</>}
                <p>
                  {order.dosageInstruction} {order.frequency}
                  {order.specialInstructions ? ` ${order.specialInstructions}` : ''}
                  {order.duration ? ` × ${order.duration}` : ''}
                </p>
              </li>
            );
          })}
        </ul>
        {currentPrescription.patientAllergies.some(item => item !== 'NKDA') && (
          <p className="picking-allergies"><strong>Allergies</strong> · {currentPrescription.patientAllergies.join(', ')}</p>
        )}
      </section>

      <section className="picking-basket" aria-labelledby="picking-basket">
        <div className="picking-basket-heading">
          <h3 id="picking-basket"><ShoppingCart size={18} aria-hidden="true" /> Basket</h3>
          <p aria-live="polite">{selectedMedications.length} of {requiredMedIds.length} picked</p>
        </div>
        {selectedMedications.length > 0 && (
          <ul>
            {selectedMedications.map((id) => {
              const medication = getMedicationById(id);
              if (!medication) return null;
              const name = medication.genericName;
              return (
                <li key={id} data-flagged={feedback?.wrong.includes(id)}>
                  <span>{name}{medication.strength && !name.includes(medication.strength) ? ` · ${medication.strength}` : ''}</span>
                  {isCorrect ? <CheckCircle2 size={20} aria-hidden="true" /> : (
                    <button type="button" onClick={() => handleSelectMedication(id)} aria-label={`Return ${name} to the shelf`}>
                      <X size={18} aria-hidden="true" />
                    </button>
                  )}
                </li>
              );
            })}
          </ul>
        )}
        {feedback && (
          <div className="reply-feedback" data-success={isCorrect} key={checks}>
            <section className="preceptor-note">
              <h3 ref={feedbackHeading} tabIndex={-1}>
                {isCorrect ? <CheckCircle2 size={20} aria-hidden="true" /> : <AlertCircle size={20} aria-hidden="true" />}
                {isCorrect ? 'Every item matches' : 'Check the basket again'}
              </h3>
              {isCorrect ? <p>Medicine, strength and form match the prescription.</p> : <>
                {feedback.wrong.length > 0 && <p>{feedback.allergic.length > 0
                  ? <><strong>{feedback.allergic.map(description).join(', ')}</strong> matches a recorded allergy. Return every item that isn’t on the prescription.</>
                  : <>Return <strong>{feedback.wrong.map(description).join(', ')}</strong>. Compare the name and strength with the prescription.</>}</p>}
                {feedback.missing > 0 && <p>{feedback.missing} prescribed {feedback.missing === 1 ? 'item was' : 'items were'} missing.</p>}
              </>}
            </section>
          </div>
        )}
        {isCorrect ? (
          <button type="button" onClick={nextStage} className="shift-button picking-action w-full justify-center">
            Go to the counselling counter <ArrowRight size={18} aria-hidden="true" />
          </button>
        ) : (
          <button type="button" onClick={handleSubmit} disabled={!selectedMedications.length} className="shift-button picking-action w-full justify-center">
            <Package size={19} aria-hidden="true" /> Check basket
          </button>
        )}
        <a className="picking-return-link" href="#pharmacy-scene">Back to the 3D shelves</a>
      </section>

      {!isCorrect && <details className="picking-stock-list">
        <summary>Pick from a text list</summary>
        {Object.entries(availableMedicationsByCategory).map(([category, medicines]) => (
          <section key={category}>
            <h3>{category}</h3>
            <ul>
              {medicines.map((medication) => {
                const selected = selectedMedications.includes(medication.id);
                return (
                  <li key={medication.id}>
                    <button type="button" aria-pressed={selected} onClick={() => handleSelectMedication(medication.id)}>
                      <span><strong>{medication.genericName}</strong><small>{[medication.strength, medication.dosageForm, medication.brandName].filter(Boolean).join(' · ')}</small></span>
                      {selected ? <CheckCircle size={18} aria-hidden="true" /> : <Plus size={18} aria-hidden="true" />}
                    </button>
                  </li>
                );
              })}
            </ul>
          </section>
        ))}
      </details>}
    </div>
  );
};
