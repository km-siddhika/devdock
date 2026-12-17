import type { SceneMode, User } from '../types';
import { BrandLogo } from './BrandLogo';

interface NavbarProps {
  user: User | null;
  sceneMode: SceneMode;
  onNavigateSection: (sectionId: string) => void;
  onOpenAuth: () => void;
}

export function Navbar({ user, sceneMode, onNavigateSection, onOpenAuth }: NavbarProps) {
  const firstName = user ? user.fullName.split(/\s+/)[0] : '';

  return (
    <header className="fixed top-0 inset-x-0 z-30 h-16 px-5 md:px-10 bg-[#060a06]/92 border-b border-[#253320] flex items-center justify-between gap-8">
      {/* Zone 1: Single-element brand mark */}
      <button
        type="button"
        onClick={() => onNavigateSection('top')}
        className="whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-[#a3ff12] focus-visible:outline-offset-4"
      >
        <BrandLogo size="sm" showWordmark />
      </button>

      {/* Zone 2: 4 concise single-line nav links */}
      <nav
        aria-label="Primary navigation"
        className="hidden md:flex items-center gap-7 text-sm font-medium text-[#b8c1b1]"
      >
        <button
          type="button"
          onClick={() => onNavigateSection('top')}
          className="hover:text-[#a3ff12] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
        >
          Home
        </button>
        <button
          type="button"
          onClick={() => onNavigateSection('events')}
          className="hover:text-[#a3ff12] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
        >
          Events
        </button>
        <button
          type="button"
          onClick={() => onNavigateSection('journey')}
          className="hover:text-[#a3ff12] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
        >
          Journey
        </button>
        <button
          type="button"
          onClick={() => onNavigateSection('contact')}
          className="hover:text-[#a3ff12] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
        >
          Contact
        </button>
      </nav>

      {/* Zone 3: Single primary action */}
      <div className="shrink-0">
        <button
          type="button"
          onClick={onOpenAuth}
          className={`px-4 py-2 rounded-lg text-sm font-semibold whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
            user
              ? 'bg-[#121c10] text-[#f4f6ef] border border-[#3a4f30] hover:border-[#a3ff12]'
              : sceneMode === 'run'
                ? 'bg-[#121c10] text-[#a3ff12] border border-[#a3ff12]/60 hover:bg-[#1a2816]'
                : 'bg-[#a3ff12] text-[#050805] hover:bg-[#b5ff3b]'
          }`}
        >
          {user ? firstName : 'Sign In'}
        </button>
      </div>
    </header>
  );
}
