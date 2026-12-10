'use client';

import { useEffect, useState } from 'react';
import { isMobilePhoneFromHeaders } from '@/utils/device';

export function useIsMobilePhone(serverInitial: boolean): boolean {
  const [isMobilePhone, setIsMobilePhone] = useState<boolean>(serverInitial);

  useEffect(() => {
    const evaluate = () => {
      const nav = navigator as Navigator & {
        userAgentData?: { mobile?: boolean };
      };
      const chMobile = nav.userAgentData?.mobile ? '?1' : '?0';
      const uaMobile = isMobilePhoneFromHeaders(navigator.userAgent, chMobile);

      const coarseTouch =
        typeof window.matchMedia === 'function' &&
        window.matchMedia('(hover: none) and (pointer: coarse)').matches;
      const smallDeviceScreen =
        Math.min(window.screen.width, window.screen.height) <= 768;

      setIsMobilePhone(uaMobile || (coarseTouch && smallDeviceScreen));
    };

    evaluate();
    window.addEventListener('resize', evaluate);
    window.addEventListener('orientationchange', evaluate);
    return () => {
      window.removeEventListener('resize', evaluate);
      window.removeEventListener('orientationchange', evaluate);
    };
  }, []);

  return isMobilePhone;
}
