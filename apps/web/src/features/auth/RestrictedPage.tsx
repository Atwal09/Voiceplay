import { useTranslation } from 'react-i18next';
import { ShieldAlert } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { useAuthStore } from '@/stores/auth';

export default function RestrictedPage() {
  const { t } = useTranslation();
  const logout = useAuthStore((s) => s.logout);
  return (
    <div className="absolute inset-0 grid place-items-center px-8">
      <div className="flex flex-col items-center text-center">
        <div className="mb-5 grid h-20 w-20 place-items-center rounded-3xl bg-danger/12 border border-danger/30">
          <ShieldAlert className="h-9 w-9 text-danger" />
        </div>
        <h1 className="text-[22px] font-black">Account suspended</h1>
        <p className="mt-2 max-w-[280px] text-[14px] leading-relaxed text-muted">
          This account has been suspended by the moderation team. If you think this is a mistake, contact support.
        </p>
        <Button variant="outline" className="mt-6" onClick={() => void logout()}>
          {t('settings.logout')}
        </Button>
      </div>
    </div>
  );
}
