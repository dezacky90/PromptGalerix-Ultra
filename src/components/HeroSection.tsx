import { Play, Plus, Info } from 'lucide-react';

interface HeroSectionProps {
  title: string;
  description: string;
  thumbnailUrl?: string;
  duration?: number;
  difficulty?: string;
  onPlay: () => void;
  onAddToList?: () => void;
  isInList?: boolean;
}

export function HeroSection({
  title,
  description,
  thumbnailUrl,
  duration,
  difficulty,
  onPlay,
  onAddToList,
  isInList = false,
}: HeroSectionProps) {
  return (
    <div className="relative w-full h-[65vh] min-h-[480px] mb-6 overflow-hidden">
      <div className="absolute inset-0 pointer-events-none">
        {thumbnailUrl ? (
          <img
            src={thumbnailUrl}
            alt={title}
            className="w-full h-full object-cover"
            draggable={false}
          />
        ) : (
          <div className="w-full h-full bg-gradient-to-br from-gray-800 to-gray-900" />
        )}
        <div className="absolute inset-0 bg-gradient-to-r from-black/80 via-black/50 to-transparent" />
        <div className="absolute inset-0 bg-gradient-to-t from-black via-transparent to-transparent" />
      </div>

      <div className="relative h-full max-w-7xl mx-auto px-4 md:px-8 lg:px-12 xl:px-16 flex items-center">
        <div className="max-w-2xl">
          <h1 className="text-4xl md:text-6xl font-bold text-white mb-4 drop-shadow-lg">
            {title}
          </h1>

          <div className="flex items-center gap-3 mb-4">
            {difficulty && (
              <span className="px-3 py-1 bg-white/90 text-gray-900 text-sm font-semibold rounded">
                {difficulty}
              </span>
            )}
            {duration && (
              <span className="text-white text-sm font-medium drop-shadow">
                {duration} minutes
              </span>
            )}
          </div>

          <p className="text-white text-base md:text-lg mb-5 drop-shadow-lg leading-relaxed line-clamp-3">
            {description}
          </p>

          <div className="flex items-center gap-3">
            <button
              onClick={onPlay}
              className="flex items-center gap-2 px-8 py-3 bg-white text-black rounded font-bold hover:bg-white/90 transition shadow-lg"
            >
              <Play size={20} fill="currentColor" />
              Play
            </button>

            {onAddToList && (
              <button
                onClick={onAddToList}
                className="flex items-center gap-2 px-6 py-3 bg-gray-500/80 text-white rounded font-bold hover:bg-gray-500/60 transition backdrop-blur-sm"
              >
                {isInList ? (
                  <>
                    <Info size={20} />
                    More Info
                  </>
                ) : (
                  <>
                    <Plus size={20} />
                    My List
                  </>
                )}
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
