import { headers } from 'next/headers';
import { RockPizzaApp } from '@/views/pages/RockPizzaApp';
import { isMobilePhoneFromHeaders } from '@/utils/device';

export const dynamic = 'force-dynamic';

export default async function HomePage() {
  const hdrs = await headers();
  const ua = hdrs.get('user-agent');
  const chMobile = hdrs.get('sec-ch-ua-mobile');
  const initialIsMobilePhone = isMobilePhoneFromHeaders(ua, chMobile);

  return <RockPizzaApp initialIsMobilePhone={initialIsMobilePhone} />;
}
