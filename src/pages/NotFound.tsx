import { Link } from 'react-router-dom';
import { ArrowLeft, Compass } from 'lucide-react';
import { Button } from '../components/ui/Button';

export function NotFound() {
  return (
    <div className="flex min-h-[60vh] flex-col items-center justify-center text-center">
      <div className="grid h-14 w-14 place-items-center rounded-2xl bg-brand-50 text-brand-600">
        <Compass size={26} />
      </div>
      <p className="mt-4 text-[11px] font-bold uppercase tracking-[0.18em] text-brand-600">404</p>
      <h1 className="mt-1 text-2xl font-bold tracking-tight text-ink-900">Page not found</h1>
      <p className="mt-1.5 max-w-sm text-sm text-slate-500">
        The page you are looking for does not exist. Return to the dashboard to continue your risk
        analysis.
      </p>
      <Link to="/" className="mt-5">
        <Button icon={<ArrowLeft size={15} />}>Back to dashboard</Button>
      </Link>
    </div>
  );
}
