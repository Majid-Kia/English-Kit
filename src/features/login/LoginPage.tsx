import { useState, type FormEvent } from 'react';
import { Button, Card, Notice, PageTitle } from '../../components/ui';
import { checkLogin, rememberSignIn } from '../../lib/auth';

const INPUT = 'mt-1 min-h-12 w-full rounded-xl border border-stone-300 bg-white px-3 text-lg';

export default function LoginPage({ onSignedIn }: { onSignedIn: () => void }) {
  const [user, setUser] = useState('');
  const [pass, setPass] = useState('');
  const [failed, setFailed] = useState(false);

  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (!checkLogin(user, pass)) {
      setFailed(true);
      return;
    }
    rememberSignIn();
    onSignedIn();
  };

  return (
    <main className="mx-auto flex min-h-dvh max-w-sm flex-col justify-center px-4 py-8">
      <PageTitle>ورود</PageTitle>
      <Card>
        <form onSubmit={submit} className="space-y-4">
          <label className="block font-semibold">
            نام کاربری
            <input
              name="username"
              dir="ltr"
              inputMode="numeric"
              autoComplete="username"
              required
              value={user}
              onChange={(e) => {
                setUser(e.target.value);
                setFailed(false);
              }}
              className={INPUT}
            />
          </label>
          <label className="block font-semibold">
            رمز عبور
            <input
              name="password"
              type="password"
              dir="ltr"
              inputMode="numeric"
              autoComplete="current-password"
              required
              value={pass}
              onChange={(e) => {
                setPass(e.target.value);
                setFailed(false);
              }}
              className={INPUT}
            />
          </label>
          {failed && <Notice tone="error">نام کاربری یا رمز عبور درست نیست.</Notice>}
          <Button type="submit" variant="primary" big className="w-full">
            ورود
          </Button>
        </form>
      </Card>
    </main>
  );
}
