import { redirect } from 'next/navigation';
import { getRole } from '@/lib/auth';
import { login } from './actions';
import { Star } from '@/components/ui';

export default async function LockScreen({
  searchParams,
}: {
  searchParams: { error?: string };
}) {
  const role = await getRole();
  if (role === 'admin') redirect('/admin');
  if (role === 'client') redirect('/portal');

  return (
    <main className="min-h-dvh flex flex-col items-center justify-center px-6 py-12">
      <div className="w-full max-w-sm text-center">
        <div className="flex justify-center text-navy mb-6">
          <Star className="h-14 w-14" />
        </div>
        <p className="smallcaps text-navy text-xs font-bold wordmark mb-1">
          Northern Star Systems
        </p>
        <p className="smallcaps text-ember text-[10px] mb-8">Creative Studio</p>

        <h1 className="font-display text-4xl text-navy mb-2">Love Is Magic</h1>
        <p className="text-navy-soft text-sm mb-10">Private client portal</p>

        <form action={login} className="space-y-4">
          <input
            type="password"
            name="passcode"
            required
            autoFocus
            placeholder="Enter your passcode"
            autoComplete="off"
            className="w-full rounded-lg border border-navy/20 bg-white px-4 py-3 text-center text-lg tracking-widest text-navy outline-none focus:border-ember"
          />
          {searchParams.error && (
            <p className="text-ember text-sm">That passcode didn&rsquo;t match — try again.</p>
          )}
          <button
            type="submit"
            className="w-full rounded-lg bg-navy px-4 py-3 text-cream smallcaps text-xs font-bold hover:bg-navy-deep transition-colors"
          >
            Enter portal
          </button>
        </form>

        <p className="mt-10 text-xs text-navy-soft/70">
          Confidential · Prepared for Christina Skytt
        </p>
      </div>
    </main>
  );
}
