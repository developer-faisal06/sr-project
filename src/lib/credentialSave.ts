// Ask the browser's own password manager to save/update a credential after a
// successful sign-in, registration, or password change. The password goes
// ONLY into the browser's encrypted password vault (Google Password Manager
// on Android/Chrome, etc.) — this app never stores passwords itself. The
// browser then autofills the email + password on the next visit and offers
// every saved account in a chooser, so multiple emails can be saved.
// Silently no-ops where the Credential Management API is unavailable.
export function offerCredentialSave(email: string, password: string) {
  try {
    if (!email || !password) return;
    const nav: any = navigator as any;
    const PC: any = (window as any).PasswordCredential;
    if (!nav?.credentials?.store || typeof PC === 'undefined') return;
    const cred = new PC({ id: email, name: email, password });
    nav.credentials.store(cred).catch(() => {});
  } catch {}
}
