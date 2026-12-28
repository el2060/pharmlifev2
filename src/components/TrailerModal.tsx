import { ArrowRight } from 'lucide-react';
import { Modal } from './Modal';

interface TrailerModalProps {
  isOpen: boolean;
  onClose: () => void;
  onStart: () => void;
}

/** The video loads only after the learner opens this, so it never slows the homepage. */
export function TrailerModal({ isOpen, onClose, onStart }: TrailerModalProps) {
  const base = import.meta.env.BASE_URL;
  return (
    <Modal isOpen={isOpen} onClose={onClose} title="Pharm Life in one minute">
      <div className="trailer">
        <video controls autoPlay playsInline preload="metadata" poster={`${base}trailer-poster.jpg`} aria-label="Pharm Life trailer">
          <source src={`${base}trailer.mp4`} type="video/mp4" />
          <track kind="captions" srcLang="en" label="English" src={`${base}trailer.vtt`} />
        </video>
        <button type="button" className="shift-button" onClick={onStart}>
          Start your shift <ArrowRight size={19} aria-hidden="true" />
        </button>
      </div>
    </Modal>
  );
}
