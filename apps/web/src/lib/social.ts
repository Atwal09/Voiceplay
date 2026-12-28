/** Minimal social sign-in helpers. SDKs load lazily and only when the app keys are configured. */
export class SocialError extends Error {
  constructor(public code: 'not_configured' | 'cancelled' | 'failed', message: string) {
    super(message);
  }
}

const GOOGLE_CLIENT_ID = import.meta.env.VITE_GOOGLE_CLIENT_ID as string | undefined;
const FACEBOOK_APP_ID = import.meta.env.VITE_FACEBOOK_APP_ID as string | undefined;

function loadScript(src: string, id: string): Promise<void> {
  return new Promise((resolve, reject) => {
    if (document.getElementById(id)) return resolve();
    const s = document.createElement('script');
    s.id = id;
    s.src = src;
    s.async = true;
    s.defer = true;
    s.onload = () => resolve();
    s.onerror = () => reject(new SocialError('failed', 'Could not load the sign-in SDK'));
    document.head.appendChild(s);
  });
}

/** Google Identity Services – returns an ID token that the API verifies server-side. */
export async function googleSignIn(): Promise<string> {
  if (!GOOGLE_CLIENT_ID) throw new SocialError('not_configured', 'Google sign-in is not configured');
  await loadScript('https://accounts.google.com/gsi/client', 'google-gsi');
  await new Promise<void>((resolve) => {
    if ((window as any).google?.accounts?.id) return resolve();
    const t = setInterval(() => {
      if ((window as any).google?.accounts?.id) {
        clearInterval(t);
        resolve();
      }
    }, 100);
  });
  return new Promise((resolve, reject) => {
    const g = (window as any).google.accounts.id;
    g.initialize({
      client_id: GOOGLE_CLIENT_ID,
      callback: (r: { credential?: string }) => (r.credential ? resolve(r.credential) : reject(new SocialError('failed', 'Google returned no credential'))),
      auto_select: false,
      cancel_on_tap_outside: true,
    });
    const prompt = () => g.prompt();
    // GIS prompt cannot detect cancel directly; treat "skipped" as cancelled
    g.prompt((n: { isNotDisplayed?: boolean; isDismissed?: boolean }) => {
      if (n?.isDismissed || n?.isNotDisplayed) reject(new SocialError('cancelled', 'cancelled'));
    });
    setTimeout(prompt, 0);
  });
}

/** Facebook SDK – returns a user access token that the API verifies server-side. */
export async function facebookSignIn(): Promise<string> {
  if (!FACEBOOK_APP_ID) throw new SocialError('not_configured', 'Facebook login is not configured');
  await new Promise<void>((resolve, reject) => {
    if ((window as any).FB?.getAuthResponse) return resolve();
    (window as any).fbAsyncInit = () => {
      (window as any).FB.init({ appId: FACEBOOK_APP_ID, cookie: true, xfbml: false, version: 'v19.0' });
      resolve();
    };
    loadScript('https://connect.facebook.net/en_US/sdk.js', 'facebook-jssdk').catch(reject);
    setTimeout(() => ((window as any).FB ? resolve() : reject(new SocialError('failed', 'Facebook SDK timeout'))), 8000);
  });
  return new Promise((resolve, reject) => {
    (window as any).FB.login(
      (res: { authResponse?: { accessToken: string }; status?: string }) => {
        if (res?.authResponse?.accessToken) resolve(res.authResponse.accessToken);
        else reject(new SocialError('cancelled', 'cancelled'));
      },
      { scope: 'email,public_profile' },
    );
  });
}
