import { lazy, Suspense, useEffect, useRef, useState, type ReactNode } from 'react';
import { ArrowDown, ArrowRight, Eye, House, Map, RotateCcw, RotateCw, Star, Volume2, VolumeX } from 'lucide-react';
import { motion } from 'framer-motion';
import { countStars, useGameStore } from '../store/gameStore';
import { getPharmacyQueueNumber, useShiftScene } from '../scene/shiftScene';
import type { PharmacyView } from '../scene/pharmacyWorld';
import { useShiftAudio } from '../scene/useShiftAudio';
import { Modal } from './Modal';
import { Button } from './Button';
import { StationRoute, stations } from './PharmacyScene';

/** Celebrates a star next to the running total as it is earned. */
function Gain({ value }: { value: number }) {
  const previous = useRef(value);
  const [gains, setGains] = useState(0);
  useEffect(() => {
    if (value > previous.current) setGains(count => count + 1);
    previous.current = value;
  }, [value]);
  return gains ? <span className="score-gain" key={gains} role="status"><span aria-hidden="true">+1</span><span className="sr-only">Star earned</span></span> : null;
}

const PharmacyViewport = lazy(() => import('../scene/PharmacyViewport'));

interface HUDProps {
  onBackToHome: () => void;
  onRestart: () => void;
  caseCount: number;
  children: ReactNode;
}

export function HUD({ onBackToHome, onRestart, caseCount, children }: HUDProps) {
  const { currentStage, currentLevel, currentPrescription, checks, caseResults, isLevelComplete } = useGameStore();
  const stars = countStars([...caseResults.flatMap(result => result.checks), ...(isLevelComplete ? [] : checks)]);
  const [showConfirmModal, setShowConfirmModal] = useState(false);
  const [navigation, setNavigation] = useState<{ step: string; view: PharmacyView; taskOpen: boolean }>();
  const [deskInset, setDeskInset] = useState(0);
  const [rotationRequest, setRotationRequest] = useState(0);
  const deskRef = useRef<HTMLDivElement>(null);
  const sceneRef = useRef<HTMLElement>(null);
  const openTaskButton = useRef<HTMLButtonElement>(null);
  const restoreSceneFocus = useRef(false);
  const reopenTask = useRef<'desk' | 'scene' | null>(null);
  const step = `${currentLevel}-${currentStage}`;
  const previousStep = useRef(step);
  const currentNavigation = navigation?.step === step ? navigation : undefined;
  const view = currentNavigation?.view ?? currentStage;
  const previewing = view !== currentStage;
  const savedTaskOpen = currentNavigation?.taskOpen ?? (currentStage === 'typing' || currentStage === 'picking');
  const taskOpen = !previewing && savedTaskOpen;
  const pickingLayout = currentStage === 'picking' && !previewing;
  const scene = useShiftScene();
  const moment = scene?.moment?.stage === currentStage ? scene.moment : undefined;
  const queueNumber = getPharmacyQueueNumber(currentLevel);
  const queueOutcome = moment?.gesture === 'hold' ? 'On hold' : moment?.gesture === 'handover' ? 'Collected' : null;
  const taskLabel = moment?.actionLabel ?? (currentStage === 'receiving' ? 'Open patient file'
    : currentStage === 'dispensing' ? 'Start counselling' : 'Open workstation');
  const shelfProducts = pickingLayout ? moment?.products : undefined;
  const basketCount = moment?.products?.filter(({ selected }) => selected).length ?? 0;
  const audio = useShiftAudio(currentStage, currentLevel, moment?.gesture, basketCount);

  useEffect(() => {
    sceneRef.current?.querySelector('h1')?.focus({ preventScroll: true });
  }, []);

  useEffect(() => {
    const desk = deskRef.current;
    if (!desk) return;
    const desktop = window.matchMedia('(min-width: 851px)');
    const measure = () => setDeskInset(taskOpen && !pickingLayout && desktop.matches ? desk.clientWidth + 20 : 0);
    const observer = new ResizeObserver(measure);
    observer.observe(desk);
    desktop.addEventListener('change', measure);
    measure();
    return () => {
      observer.disconnect();
      desktop.removeEventListener('change', measure);
    };
  }, [pickingLayout, taskOpen]);

  useEffect(() => {
    if (!taskOpen && restoreSceneFocus.current) {
      restoreSceneFocus.current = false;
      sceneRef.current?.scrollIntoView({ block: 'nearest' });
      const marker = sceneRef.current?.querySelector<HTMLElement>('.world-marker');
      (marker ?? openTaskButton.current)?.focus({ preventScroll: true });
    }
    if (!taskOpen || !reopenTask.current) return;
    const task = document.getElementById('workstation');
    const control = reopenTask.current === 'scene'
      ? task?.querySelector<HTMLElement>('[data-scene-task]')
      : null;
    reopenTask.current = null;
    (control ?? task)?.focus();
  }, [taskOpen, view]);

  useEffect(() => {
    if (deskRef.current) deskRef.current.scrollTop = 0;
    if (previousStep.current !== step) {
      if (window.matchMedia('(max-width: 850px)').matches) {
        sceneRef.current?.scrollIntoView({ block: 'start', behavior: 'instant' });
      }
      sceneRef.current?.querySelector('h1')?.focus({ preventScroll: true });
    }
    previousStep.current = step;
  }, [step]);

  useEffect(() => {
    if (moment?.gesture === 'handover' && window.matchMedia('(max-width: 850px)').matches) {
      sceneRef.current?.scrollIntoView({ block: 'start', behavior: 'instant' });
    }
  }, [moment?.gesture]);

  function showTask(focus = false) {
    if (focus) {
      if (taskOpen) document.getElementById('workstation')?.focus();
      else reopenTask.current = 'desk';
    }
    setNavigation({ step, view: currentStage, taskOpen: true });
  }

  function visitStation(target: PharmacyView) {
    if (target === currentStage) {
      if (previewing) returnToCase();
      else showTask(true);
    } else {
      setNavigation({ step, view: target, taskOpen: savedTaskOpen });
    }
  }

  function returnToCase() {
    if (savedTaskOpen) reopenTask.current = 'desk';
    else restoreSceneFocus.current = true;
    setNavigation({ step, view: currentStage, taskOpen: savedTaskOpen });
  }

  function handleSceneAction() {
    if (!taskOpen) {
      if (moment?.canActFromScene) scene?.action.current?.();
      else reopenTask.current = 'scene';
      showTask();
      return;
    }
    if (moment?.canActFromScene) scene?.action.current?.();
  }

  function closeTask() {
    restoreSceneFocus.current = true;
    setNavigation({ step, view: currentStage, taskOpen: false });
  }

  return (
    <>
      <header className="shift-hud">
        <div className="shift-bar">
          <button type="button" className="shift-home" aria-label="Pharm Life home" onClick={() => setShowConfirmModal(true)}>
            <House size={21} aria-hidden="true" /> <span>Pharm Life</span>
          </button>
          <StationRoute activeStage={currentStage} />
          <dl className="shift-totals" title="One star for each decision right first time">
            <div><dt><Star size={22} aria-hidden="true" /> Stars</dt><dd><span key={stars}>{stars}</span><Gain value={stars} /></dd></div>
          </dl>
          {audio.supported && (
            <button type="button" className="shift-sound" aria-label="Shift sounds" aria-pressed={audio.enabled} title={audio.enabled ? 'Mute shift sounds' : 'Enable shift sounds'} onClick={audio.toggle}>
              {audio.enabled ? <Volume2 size={18} aria-hidden="true" /> : <VolumeX size={18} aria-hidden="true" />}
            </button>
          )}
          <button type="button" className="shift-restart" aria-label="Restart shift" title="Restart shift" onClick={onRestart}>
            <RotateCcw size={19} aria-hidden="true" /> <span className="shift-restart-word">Restart</span>
          </button>
        </div>
      </header>

      <div className="shift-layout" data-task-open={taskOpen} data-picking={pickingLayout} data-station={currentStage}>
        <section ref={sceneRef} id="pharmacy-scene" tabIndex={-1} className="play-scene" aria-label="Pharmacy scene">
          <motion.div
            key={`${view}-${currentLevel}`}
            className="play-scene-title"
            data-station={view}
            initial={{ opacity: 0, y: -5 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.25 }}
          >
            <div>
              <p className="scene-kicker">
                {previewing ? 'Explore' : `Case ${currentLevel} of ${caseCount}`}
                {!previewing && <span className="case-pips" aria-hidden="true">
                  {Array.from({ length: caseCount }, (_, index) => (
                    <i key={index} data-state={index + 1 < currentLevel ? 'done' : index + 1 === currentLevel ? 'current' : undefined} />
                  ))}
                </span>}
              </p>
              <h1 tabIndex={-1}>{view === 'overview' ? 'Pharmacy map' : stations[view].place}</h1>
              <p className="workstation-patient" aria-live="polite">
                {previewing ? view === 'overview' ? `Active task · ${stations[currentStage].name}` : stations[view].objective : currentPrescription?.patientName}
              </p>
            </div>
            {!previewing && <div key={queueOutcome} className="queue-display" data-outcome={Boolean(queueOutcome)} role="group" aria-label="Current queue ticket">
              <span>Queue</span>
              <strong>{queueNumber}</strong>
              {queueOutcome && <span className="queue-outcome" role="status">{queueOutcome}</span>}
            </div>}
          </motion.div>
          <Suspense fallback={<div className="pharmacy-world"><p className="world-status" role="status">Opening the pharmacy…</p></div>}>
            <PharmacyViewport
              stage={currentStage}
              view={view}
              deskInset={deskInset}
              reading={taskOpen}
              rotationRequest={rotationRequest}
              caseNumber={currentLevel}
              onTask={handleSceneAction}
              showTaskMarker={!taskOpen || moment?.canActFromScene === true}
              taskMarkerLabel={taskLabel}
              onVisit={visitStation}
              moment={moment}
              onChoose={(id) => scene?.choose.current?.(id)}
            />
          </Suspense>
          <div className="world-controls">
            {view !== 'overview' && (
              <button type="button" className="world-control" aria-label="Pharmacy map" onClick={() => visitStation('overview')}>
                <Map size={17} aria-hidden="true" /> <span><span className="map-prefix">Pharmacy </span>map</span>
              </button>
            )}
            <button type="button" className="world-control scene-rotate" onClick={() => setRotationRequest(count => count + 1)} aria-label="Rotate 3D view">
              <RotateCw size={17} aria-hidden="true" /> Rotate
            </button>
            {!taskOpen && (
              <button ref={openTaskButton} type="button" className={`world-control ${previewing ? '' : 'scene-task-fallback'}`} onClick={previewing ? returnToCase : handleSceneAction}>
                {previewing ? 'Return to your station' : taskLabel} <ArrowRight size={15} aria-hidden="true" />
              </button>
            )}
          </div>
          {taskOpen && (
            <a className="mobile-task-link" href={shelfProducts?.length ? '#picking-basket' : '#workstation'}>
              {shelfProducts?.length ? `Basket (${basketCount})` : 'Go to task'} <ArrowDown size={14} aria-hidden="true" />
            </a>
          )}
        </section>
        <div ref={deskRef} className="shift-task" hidden={!taskOpen}>
          {!pickingLayout && taskOpen && (
            <div className="task-dock-controls">
              <p><strong>{currentPrescription?.patientName}</strong>{moment?.stepLabel && <span>{moment.stepLabel}</span>}</p>
              <button type="button" onClick={closeTask}><Eye size={18} aria-hidden="true" /> Look around</button>
            </div>
          )}
          {children}
        </div>
      </div>

      <Modal isOpen={showConfirmModal} onClose={() => setShowConfirmModal(false)} title="Leave the shift?">
        <div className="space-y-4">
          <p>Leaving clears your progress and stars for this shift.</p>
          <div className="flex gap-3">
            <Button variant="danger" onClick={onBackToHome} fullWidth>Leave shift</Button>
            <Button variant="secondary" onClick={() => setShowConfirmModal(false)} fullWidth>Stay on shift</Button>
          </div>
        </div>
      </Modal>
    </>
  );
}
