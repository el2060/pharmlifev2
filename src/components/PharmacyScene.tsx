import { lazy, Suspense } from 'react';
import { ArrowDownToLine, Check, ClipboardList, MessageCircle, Printer } from 'lucide-react';
import type { GameStage } from '../types/game.types';
import type { PharmacyView } from '../scene/pharmacyWorld';
import type { PharmacyRenderer } from '../scene/PharmacyViewport';

export const stations = {
  receiving: { name: 'Receiving', place: 'Prescription counter', icon: ClipboardList, objective: 'Which details support your decision to proceed or hold?' },
  typing: { name: 'Typing', place: 'Label station', icon: Printer, objective: 'Can you turn the prescription into clear directions?' },
  picking: { name: 'Picking & packing', place: 'Medication shelves', icon: ArrowDownToLine, objective: 'Do the name, strength and form match each order?' },
  dispensing: { name: 'Dispensing', place: 'Counselling counter', icon: MessageCircle, objective: 'How would you explain each medicine to the patient?' },
};

const stationOrder: GameStage[] = ['receiving', 'typing', 'picking', 'dispensing'];
const stationVerbs = { receiving: 'Receive', typing: 'Label', picking: 'Pick', dispensing: 'Counsel' };

interface StationRouteProps {
  activeStage?: GameStage;
  viewedStage?: GameStage;
  onVisit?: (stage: GameStage) => void;
}

export function StationRoute({ activeStage, viewedStage, onVisit }: StationRouteProps) {
  return (
    <ol className="station-route" aria-label="Pharmacy workflow">
      {stationOrder.map((stage, index) => {
        const active = stage === activeStage;
        const complete = activeStage !== undefined && index < stationOrder.indexOf(activeStage);
        const preview = stage === viewedStage && !active;
        const Icon = complete ? Check : stations[stage].icon;
        const content = (
          <>
            <span className="station-route-icon"><Icon size={19} aria-hidden="true" /></span>
            <span>
              <strong>{activeStage ? stationVerbs[stage] : stations[stage].name}</strong>
              {!activeStage && <small>{stations[stage].place}</small>}
            </span>
            {activeStage
              ? <span className="sr-only">{active ? 'Current station' : complete ? 'Complete' : 'Upcoming'}</span>
              : onVisit && <span className="sr-only">Preview station</span>}
          </>
        );

        return (
          <li key={stage} data-station={stage} aria-current={active ? 'step' : undefined} className={complete ? 'station-done' : undefined} data-preview={preview || undefined}>
            {onVisit ? <button type="button" aria-pressed={preview} onClick={() => onVisit(stage)}>{content}</button> : content}
          </li>
        );
      })}
    </ol>
  );
}

const PharmacyViewport = lazy(() => import('../scene/PharmacyViewport'));

export function PharmacyArt({ view, onRendererChange }: { view?: PharmacyView; onRendererChange?: (renderer: PharmacyRenderer) => void } = {}) {
  return (
    <div className="pharmacy-art" aria-hidden="true">
      <Suspense fallback={null}><PharmacyViewport view={view} onRendererChange={onRendererChange} lobbyPreview={view !== undefined} /></Suspense>
    </div>
  );
}

export function NPLogo() {
  return <img className="np-logo" src={import.meta.env.BASE_URL + 'np-logo.png'} alt="Ngee Ann Polytechnic" />;
}
