import { useState, useEffect } from 'react';

type ConnectionSpeed = 'fast' | 'slow' | 'offline';

interface ConnectionInfo {
  speed: ConnectionSpeed;
  effectiveType?: string;
  downlink?: number;
  saveData?: boolean;
}

export function useConnectionSpeed(): ConnectionInfo {
  const [connectionInfo, setConnectionInfo] = useState<ConnectionInfo>({
    speed: 'fast'
  });

  useEffect(() => {
    const updateConnectionInfo = () => {
      if (!navigator.onLine) {
        setConnectionInfo({ speed: 'offline' });
        return;
      }

      const connection = (navigator as any).connection ||
                        (navigator as any).mozConnection ||
                        (navigator as any).webkitConnection;

      if (connection) {
        const effectiveType = connection.effectiveType;
        const downlink = connection.downlink;
        const saveData = connection.saveData;

        let speed: ConnectionSpeed = 'fast';

        if (effectiveType === 'slow-2g' || effectiveType === '2g' || effectiveType === '3g') {
          speed = 'slow';
        } else if (downlink && downlink < 1) {
          speed = 'slow';
        } else if (saveData) {
          speed = 'slow';
        }

        setConnectionInfo({
          speed,
          effectiveType,
          downlink,
          saveData
        });
      } else {
        const imageLoadStart = performance.now();
        const testImage = new Image();
        testImage.src = 'data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7';

        testImage.onload = () => {
          const loadTime = performance.now() - imageLoadStart;
          setConnectionInfo({
            speed: loadTime > 100 ? 'slow' : 'fast'
          });
        };
      }
    };

    updateConnectionInfo();

    const connection = (navigator as any).connection ||
                      (navigator as any).mozConnection ||
                      (navigator as any).webkitConnection;

    if (connection) {
      connection.addEventListener('change', updateConnectionInfo);
    }

    window.addEventListener('online', updateConnectionInfo);
    window.addEventListener('offline', updateConnectionInfo);

    return () => {
      if (connection) {
        connection.removeEventListener('change', updateConnectionInfo);
      }
      window.removeEventListener('online', updateConnectionInfo);
      window.removeEventListener('offline', updateConnectionInfo);
    };
  }, []);

  return connectionInfo;
}
