import { useEffect, useRef } from 'react';

export function useScrollRestoration(key: string, isActive: boolean) {
  const scrollPositionRef = useRef<number>(0);
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!isActive) {
      scrollPositionRef.current = window.scrollY;
      return;
    }

    const timeoutId = setTimeout(() => {
      window.scrollTo({
        top: scrollPositionRef.current,
        behavior: 'auto',
      });
    }, 0);

    return () => clearTimeout(timeoutId);
  }, [isActive]);

  return containerRef;
}
