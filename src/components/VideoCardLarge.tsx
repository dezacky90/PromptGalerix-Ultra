import { Play, Clock, CheckCircle, Lock } from 'lucide-react';
import { useState, useRef } from 'react';
import { useAuth } from '../contexts/AuthContext';

interface VideoCardLargeProps {
  id: string;
  title: string;
  thumbnailUrl?: string;
  duration?: number;
  difficulty?: string;
  isCompleted?: boolean;
  watchProgress?: number;
  isLocked?: boolean;
  onClick: () => void;
}

export function VideoCardLarge({
  title,
  thumbnailUrl,
  duration,
  difficulty,
  isCompleted,
  watchProgress = 0,
  isLocked = false,
  onClick,
}: VideoCardLargeProps) {
  const [isHovered, setIsHovered] = useState(false);
  const { user } = useAuth();
  const canAccess = !isLocked || user;
  const mouseDownPos = useRef<{ x: number; y: number } | null>(null);

  const handleMouseDown = (e: React.MouseEvent) => {
    if (e.button !== 0) return;
    mouseDownPos.current = { x: e.clientX, y: e.clientY };
  };

  const handleClick = (e: React.MouseEvent) => {
    if (!canAccess) return;

    if (!mouseDownPos.current) return;

    const deltaX = Math.abs(e.clientX - mouseDownPos.current.x);
    const deltaY = Math.abs(e.clientY - mouseDownPos.current.y);

    const threshold = 5;
    if (deltaX > threshold || deltaY > threshold) {
      mouseDownPos.current = null;
      return;
    }

    mouseDownPos.current = null;
    e.preventDefault();
    e.stopPropagation();
    onClick();
  };

  return (
    <div
      className={`relative flex-shrink-0 w-[280px] sm:w-[320px] md:w-[360px] group transition-transform duration-300 ease-out select-none ${
        !canAccess ? 'cursor-not-allowed opacity-75' : 'cursor-pointer'
      }`}
      style={{
        touchAction: 'pan-y',
        WebkitTapHighlightColor: 'transparent',
        WebkitTouchCallout: 'none',
        WebkitUserSelect: 'none'
      }}
      onMouseEnter={() => setIsHovered(true)}
      onMouseLeave={() => setIsHovered(false)}
      onMouseDown={handleMouseDown}
      onClick={handleClick}
    >
      <div className={`relative rounded-lg overflow-hidden shadow-md transition duration-300 ${
        isHovered ? 'scale-105 shadow-xl' : ''
      }`}>
        <div className="relative aspect-video bg-gray-800">
          {thumbnailUrl ? (
            <img
              src={thumbnailUrl}
              alt={title}
              className={`w-full h-full object-cover pointer-events-none ${
                !canAccess ? 'blur-sm' : ''
              }`}
              draggable={false}
            />
          ) : (
            <div className={`w-full h-full bg-gradient-to-br from-gray-700 to-gray-800 flex items-center justify-center pointer-events-none ${
              !canAccess ? 'blur-sm' : ''
            }`}>
              <Play size={48} className="text-gray-500" />
            </div>
          )}

          {!canAccess && (
            <div className="absolute inset-0 flex items-center justify-center bg-black/40 backdrop-blur-[2px]">
              <div className="w-16 h-16 bg-white rounded-full flex items-center justify-center shadow-2xl">
                <Lock className="text-gray-800" size={28} strokeWidth={2.5} />
              </div>
            </div>
          )}

          {canAccess && (
            <div className={`absolute inset-0 bg-black transition-opacity duration-300 ${
              isHovered ? 'bg-opacity-40' : 'bg-opacity-0'
            }`}>
              <div className={`absolute inset-0 flex items-center justify-center transition duration-300 ${
                isHovered ? 'opacity-100 scale-100' : 'opacity-0 scale-75'
              }`}>
                <div className="w-16 h-16 rounded-full bg-white/90 flex items-center justify-center shadow-xl">
                  <Play className="text-gray-900 ml-1" size={28} fill="currentColor" />
                </div>
              </div>
            </div>
          )}

          {duration && (
            <div className="absolute bottom-2 right-2 bg-black/80 text-white text-xs px-2 py-1 rounded flex items-center gap-1 font-medium">
              <Clock size={12} />
              {duration}m
            </div>
          )}

          {isCompleted && (
            <div className="absolute top-2 right-2 bg-green-500 text-white p-1 rounded-full shadow-lg">
              <CheckCircle size={20} fill="currentColor" />
            </div>
          )}

          {watchProgress > 0 && watchProgress < 100 && (
            <div className="absolute bottom-0 left-0 right-0 h-1 bg-gray-800/50">
              <div
                className="h-full bg-red-600 transition duration-300"
                style={{ width: `${watchProgress}%` }}
              />
            </div>
          )}
        </div>

        <div className={`absolute bottom-0 left-0 right-0 p-4 bg-gradient-to-t from-black/90 via-black/70 to-transparent transition duration-300 ${
          isHovered ? 'opacity-100' : 'opacity-0'
        }`}>
          <h3 className="text-white font-semibold text-sm line-clamp-2 mb-1">
            {title}
          </h3>
          {difficulty && (
            <span className="inline-block text-xs px-2 py-0.5 bg-white/20 text-white rounded">
              {difficulty}
            </span>
          )}
        </div>
      </div>
    </div>
  );
}
