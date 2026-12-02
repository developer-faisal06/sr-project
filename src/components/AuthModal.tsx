import React, { useState } from 'react';
import { X, Lock, Mail, User, ArrowRight, UserPlus, LogIn, KeyRound, Eye, EyeOff, Check } from 'lucide-react';
import { supabase } from '../lib/supabaseClient';
import { notifyError, notifySuccess } from '../lib/notify';
import { offerCredentialSave } from '../lib/credentialSave';
import { sendEmailVerificationOtp, verifyEmailOtp, verifyPasswordResetOtp, sendPhoneVerificationOtp, verifyPhoneOtp, dispatchApprovalEmail, captureReferralFromUrl, getStoredReferrer } from '../services/api';

// Legacy key from an old demo fallback that kept a credential in
// localStorage. Passwords must only ever live in the browser's password
// manager (see offerCredentialSave) — the helpers are gone; the key name is
// kept solely so a successful password reset can delete any legacy value
// still sitting in a user's browser.
const DEMO_CREDENTIAL_KEY = 'sr_demo_password_reset_v1';

export default function AuthModal({ isOpen, mode, recoveryMode = false, onClose, onAuthSuccess, logoUrl, otpExpiryMinutes = 2, requireEmailVerification = false, requirePhoneVerification = false }) {
  const [isLogin, setIsLogin] = useState(mode === 'login');
  const [view, setView] = useState(recoveryMode ? 'new-password' : 'auth');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [password, setPassword] = useState('');
  const [registerStep, setRegisterStep] = useState('email');
  const [registeredPhone, setRegisteredPhone] = useState('');
  const [otp, setOtp] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [rememberMe, setRememberMe] = useState(true);
  const [loading, setLoading] = useState(false);

  const [resendTimer, setResendTimer] = useState(0);
  const [registeredEmail, setRegisteredEmail] = useState('');

  React.useEffect(() => {
    let interval: any;
    if (resendTimer > 0) {
      interval = setInterval(() => {
        setResendTimer(prev => (prev > 0 ? prev - 1 : 0));
      }, 1000);
    }
    return () => clearInterval(interval);
  }, [resendTimer]);

  React.useEffect(() => {
    if (isOpen) {
      setIsLogin(mode === 'login');
      setView(recoveryMode ? 'new-password' : 'auth');
      if (view === 'success') setView('auth');
    }
  }, [isOpen, mode, recoveryMode]);

  const handleResendEmail = async () => {
    if (resendTimer > 0 || !registeredEmail) return;
    try {
      await sendEmailVerificationOtp(registeredEmail);
      await supabase.auth.resend({
        type: 'signup',
        email: registeredEmail,
        options: { emailRedirectTo: typeof window !== 'undefined' ? `${window.location.origin}` : undefined }
      }).catch(() => {});
      notifySuccess('Verification Email Resent', `A new verification email has been sent to ${registeredEmail}.`);
      setResendTimer(60); // 1 minute countdown
    } catch (e: any) {
      await notifyError('Email Delivery Failed', e?.message || 'Could not send the verification email. Please check SMTP settings or try again.');
    }
  };

  if (!isOpen) return null;

  const handleForgotPasswordRequest = async (e) => {
    if (e && e.preventDefault) e.preventDefault();
    const cleanEmail = email.trim().toLowerCase();
    if (!cleanEmail) {
      await notifyError('Email Required', 'Please enter your registered email address.');
      return;
    }
    setLoading(true);
    try {
      setRegisteredEmail(cleanEmail);
      // Fix 1.1/1.3: the server generates a 4-digit code and emails it.
      // The client never creates, sees, or stores an OTP.
      await sendEmailVerificationOtp(cleanEmail, 'Password Reset');
      setView('otp');
      setOtp('');
      // The code lives for otpExpiryMinutes (admin setting, default 2):
      // the resend countdown matches the code's real lifetime.
      setResendTimer(Math.max(1, Number(otpExpiryMinutes) || 2) * 60);
      await notifySuccess('Code Sent', 'A 4-digit verification code has been sent to your email.');
    } catch (err: any) {
      await notifyError('Request Failed', err?.message || 'Could not process password reset request.');
    } finally {
      setLoading(false);
    }
  };

  // Shared registration completion: fetch the fresh profile, fire the
  // welcome email (trigger-gated in the mailer; App retries it on first
  // authenticated load if no session exists yet), and enter the app.
  const finishRegistration = async (cleanEmail, message) => {
    const { data: profile } = await supabase
      .from('profiles')
      .select('*')
      .eq('email', cleanEmail)
      .maybeSingle();
    try {
      const { data: s } = await supabase.auth.getSession();
      if (s?.session) {
        dispatchApprovalEmail('WELCOME', {
          to: profile?.email || cleanEmail,
          name: profile?.name || cleanEmail.split('@')[0]
        }).catch(() => {});
        try { localStorage.setItem(`sr_welcome_sent_${profile?.id || cleanEmail}`, '1'); } catch {}
      }
    } catch {}
    await notifySuccess('Account Activated! 🎉', message);
    setOtp('');
    offerCredentialSave(cleanEmail, password);
    onAuthSuccess({
      email: profile?.email || cleanEmail,
      name: profile?.name || cleanEmail.split('@')[0],
      role: 'user',
      id: profile?.id || cleanEmail,
      ...profile
    });
    onClose();
  };

  const handleOtpVerification = async (e) => {
    e.preventDefault();
    const cleanOtp = otp.trim();
    const cleanEmail = (email || registeredEmail || '').trim().toLowerCase();

    if (!/^\d{4}$/.test(cleanOtp)) {
      await notifyError('Invalid Code', 'Please enter the 4-digit verification code.');
      return;
    }
    setLoading(true);
    try {
      if (view === 'register-otp') {
        // Which channels must verify is ADMIN-CONTROLLED (System Config
        // toggles): email first when required, then phone when required.
        // With both toggles off, registration never reaches this screen.
        if (registerStep === 'email') {
          const v = await verifyEmailOtp(cleanOtp, cleanEmail, 'register');
          if (!v?.success) throw new Error(v?.message || 'Invalid or expired code.');
          await supabase.from('profiles').update({ email_verified: true }).eq('email', cleanEmail);
          if (requirePhoneVerification) {
            setRegisterStep('phone');
            setOtp('');
            await notifySuccess('Email Verified', 'Now enter the 4-digit code sent to your phone.');
            return;
          }
          await finishRegistration(cleanEmail, 'Your email is verified. Welcome to SR Investment!');
          return;
        }
        const pv = await verifyPhoneOtp(registeredPhone, cleanOtp);
        if (!pv?.success) throw new Error(pv?.message || 'Invalid or expired phone code.');
        await finishRegistration(cleanEmail, 'Your account is verified. Welcome to SR Investment!');
        return;
      }

      // Forgot password: peek at the code (the reset route verifies and
      // consumes it atomically when the new password is saved).
      const v = await verifyPasswordResetOtp(cleanEmail, cleanOtp);
      if (!v?.success) throw new Error(v?.message || 'Invalid or expired code.');
      setView('new-password');
      setNewPassword('');
      setConfirmPassword('');
      await notifySuccess('Code Verified', 'Please set your new password below.');
    } catch (err) {
      await notifyError('Verification Failed', (err as any)?.message || 'Invalid or expired verification code.');
    } finally {
      setLoading(false);
    }
  };

    const handleNewPassword = async (e) => {
    e.preventDefault();
    if (newPassword.length < 6) {
      await notifyError('Password Too Short', 'Your new password must contain at least 6 characters.');
      return;
    }
    if (newPassword !== confirmPassword) {
      await notifyError('Passwords Do Not Match', 'Please enter the same password in both fields.');
      return;
    }
    if (!/^\d{4}$/.test(otp.trim())) {
      await notifyError('Code Required', 'Please verify the 4-digit code first.');
      setView('otp');
      return;
    }
    setLoading(true);
    const cleanEmail = email.trim().toLowerCase();
    try {
      const res = await fetch('/api/auth/reset-password', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: cleanEmail, otp: otp.trim(), newPassword })
      });
      const result = await res.json().catch(() => ({}));
      if (!res.ok || !result.success) {
        throw new Error(result?.error || 'Could not update password.');
      }
      try { localStorage.removeItem(DEMO_CREDENTIAL_KEY); } catch {}
      offerCredentialSave(cleanEmail, newPassword);
      await notifySuccess('Password Updated!', 'Your new password has been saved successfully. You can now sign in.');
      setNewPassword('');
      setConfirmPassword('');
      setOtp('');
      setView('auth');
      setIsLogin(true);
    } catch (err: any) {
      await notifyError('Update Failed', err?.message || 'Could not update password.');
    } finally {
      setLoading(false);
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (view === 'forgot') return handleForgotPasswordRequest(e);
    if (view === 'otp') return handleOtpVerification(e);
    if (view === 'new-password') return handleNewPassword(e);
    setLoading(true);

    const cleanEmail = email.trim().toLowerCase();

    try {
      if (isLogin) {
        // Strict Login Verification with stale session purge
        try {
          await supabase.auth.signOut({ scope: 'local' });
          if (typeof window !== 'undefined') {
            for (let i = localStorage.length - 1; i >= 0; i--) {
              const k = localStorage.key(i);
              if (k && k.includes('sb-') && k.includes('-auth-token')) {
                localStorage.removeItem(k);
              }
            }
          }
        } catch {}

        const { data: authData, error: authError } = await supabase.auth.signInWithPassword({
          email: cleanEmail,
          password
        });

        // Supabase Auth is the only password authority. Never authenticate from
        // profile/temp_password or any client-side/local fallback. (The old
        // /api/auth/login-fallback route was removed in commit 639c9a3
        // because it contained a hardcoded secret key; calling it here only
        // produced a 404 on every failed login.)
        if (authError || !authData?.user) {
          throw new Error('Invalid email or password. Please verify your credentials or use Forgot Password.');
        }

        const { data: profile } = await supabase
          .from('profiles')
          .select('*')
          .eq('email', cleanEmail)
          .maybeSingle();

        if (profile?.status === 'Suspended') {
          await supabase.auth.signOut();
          throw new Error('This account has been suspended by administration.');
        }

        const authenticatedUser = {
          email: profile?.email || authData?.user?.email || cleanEmail,
          name: profile?.name || authData?.user?.user_metadata?.full_name || cleanEmail.split('@')[0],
          role: profile?.role === 'admin' ? 'admin' : 'user',
          id: profile?.id || authData?.user?.id || 'SR' + Math.floor(100000 + Math.random() * 900000),
          ...profile
        };

        offerCredentialSave(cleanEmail, password);
        onAuthSuccess(authenticatedUser);
        onClose();
        return;
      } else {
        // Robust Registration
        if (password.length < 6) {
          throw new Error('Password must be at least 6 characters long.');
        }

        const normalizedPhone = phone.replace(/[\s()-]/g, '');
        if (!/^\+[1-9]\d{7,14}$/.test(normalizedPhone)) {
          throw new Error('Enter a valid phone number with country code, for example +8801700000000.');
        }

        const referredBy = captureReferralFromUrl() || getStoredReferrer();
        const { data: authData, error: authError } = await supabase.auth.signUp({
          email: cleanEmail,
          password,
          options: {
            data: { full_name: name || cleanEmail.split('@')[0], phone: normalizedPhone, role: 'user', company: 'SR INVESTMENT', ...(referredBy ? { referred_by: referredBy } : {}) },
            emailRedirectTo: typeof window !== 'undefined' ? `${window.location.origin}` : undefined
          }
        });
        if (authError || !authData?.user) {
          throw authError || new Error('Registration could not create the authentication account.');
        }

        const { data: createdProfile, error: profileError } = await supabase
          .from('profiles')
          .update({ phone: normalizedPhone, phone_verified: false, email_verified: false })
          .eq('auth_user_id', authData.user.id)
          .select()
          .maybeSingle();
        if (profileError) throw profileError;

        // Verification at signup is ADMIN-CONTROLLED (System Config →
        // Platform Controls): 'Require Email Verification' and 'Require
        // Phone Verification'. Both OFF → the account is complete right
        // now, no OTP is sent. Email ON → email code first; phone code
        // follows only when phone verification is also ON. Phone ON
        // alone → only the phone code.
        setRegisteredEmail(cleanEmail);
        setRegisteredPhone(normalizedPhone);
        if (!requireEmailVerification && !requirePhoneVerification) {
          await finishRegistration(cleanEmail, 'Your account is ready. Welcome to SR Investment!');
          return;
        }
        if (requireEmailVerification) {
          setRegisterStep('email');
          await sendEmailVerificationOtp(cleanEmail, 'Account Registration');
          if (requirePhoneVerification) {
            try { await sendPhoneVerificationOtp(normalizedPhone); } catch (smsErr) {
              await notifyError('Phone Code Failed', (smsErr as any)?.message || 'Could not send the phone code.');
            }
          }
          await notifySuccess('Verify Your Account', requirePhoneVerification
            ? 'We sent 4-digit codes to your email and phone. Enter the email code first.'
            : 'We sent a 4-digit code to your email. Enter it to finish signup.');
        } else {
          setRegisterStep('phone');
          await sendPhoneVerificationOtp(normalizedPhone);
          await notifySuccess('Verify Your Account', 'We sent a 4-digit code to your phone. Enter it to finish signup.');
        }
        setView('register-otp');
        setOtp('');
        return;
      }
      onClose();
    } catch (error) {
      // Keep the modal open so the user can correct the credentials.
      console.error('Authentication error:', error);
      await notifyError('Authentication Failed', error?.message || 'Please check your credentials and try again.');
    } finally {
      setLoading(false);
    }
  };


  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-slate-950/85 backdrop-blur-md">
      <div className="sr-modal-shell relative w-full max-w-md bg-[#071738] border-2 border-amber-400/50 rounded-3xl p-4 sm:p-6 shadow-2xl space-y-4 text-white">
        
        <button onClick={onClose} className="sr-touch-target absolute top-3 right-3 sm:top-5 sm:right-5 p-2 rounded-lg text-slate-400 hover:text-white flex items-center justify-center">
          <X className="w-5 h-5" />
        </button>

        <div className="flex items-center space-x-3">
          {logoUrl === null ? (
            <div className="h-10 w-[120px] shrink-0" aria-hidden="true" />
          ) : logoUrl ? (
            <img src={logoUrl} alt="SR Investment" className="h-10 w-auto max-w-[120px] object-contain shrink-0" />
          ) : (
            <div className="w-10 h-10 rounded-xl bg-gradient-to-tr from-amber-500 to-yellow-400 flex items-center justify-center text-slate-950 shadow-lg">
              {view === 'forgot' || view === 'new-password' ? <KeyRound className="w-5 h-5" /> : isLogin ? <LogIn className="w-5 h-5" /> : <UserPlus className="w-5 h-5" />}
            </div>
          )}
          <div>
            <h3 className="text-xl font-black text-amber-400">
              {view === 'forgot' ? 'Reset Password' : view === 'otp' ? 'Verify OTP Code' : view === 'new-password' ? 'Create New Password' : isLogin ? 'Login' : 'Register'}
            </h3>
            <p className="text-xs text-slate-300">SR Investment Secure Access</p>
          </div>
        </div>

        {view === 'forgot' && (
          <p className="text-xs text-slate-300 leading-relaxed">Enter your registered email address. A 4-digit verification code will be sent to your email.</p>
        )}
        {(view === 'otp' || view === 'register-otp') && (
          <p className="text-xs text-slate-300 leading-relaxed">Enter the 4-digit verification code sent to <span className="text-amber-300 font-bold break-all">{email || registeredEmail}</span>.</p>
        )}
        {view === 'new-password' && (
          <p className="text-xs text-slate-300 leading-relaxed">Choose a secure new password for your SR Investment account.</p>
        )}

        <form onSubmit={handleSubmit} method="post" action="#" autoComplete="on" className="space-y-3">
          {(view === 'otp' || view === 'register-otp') ? (
            <div className="space-y-3">
              <div className="rounded-xl border border-indigo-500/30 bg-indigo-950/30 p-3 text-center">
                <div className="inline-flex p-2 rounded-full bg-indigo-500/20 text-indigo-300 mb-1">
                  <Mail className="w-5 h-5" />
                </div>
                <p className="text-xs text-slate-200 font-semibold">Verification Code Dispatched</p>
                <p className="text-[11px] text-slate-400 mt-0.5">
                  We sent a 4-digit OTP code to <span className="text-indigo-300 font-mono font-bold break-all">{email || registeredEmail}</span>.
                </p>
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-300 mb-1 text-center">Enter 4-Digit Code</label>
                <input
                  type="text"
                  inputMode="numeric"
                  pattern="[0-9]{4}"
                  maxLength={4}
                  required
                  placeholder="----"
                  value={(otp ?? '')}
                  onChange={(e) => setOtp(e.target.value.replace(/\D/g, '').slice(0, 4))}
                  className="w-full min-w-0 px-3 py-3 min-h-[52px] rounded-xl bg-[#030a1a] border border-amber-400/50 text-lg text-white tracking-[0.5em] text-center font-black focus:border-amber-400 focus:outline-none"
                />
              </div>
              <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] pt-1">
                <button
                  type="button"
                  disabled={loading || resendTimer > 0}
                  onClick={view === 'register-otp' ? async () => {
                    try {
                      if (registerStep === 'phone') {
                        await sendPhoneVerificationOtp(registeredPhone);
                        setResendTimer(60);
                        notifySuccess('OTP Resent', `A new verification code has been sent to ${registeredPhone}`);
                      } else {
                        await sendEmailVerificationOtp(registeredEmail, 'Account Registration');
                        setResendTimer(60);
                        notifySuccess('OTP Resent', `A new verification code has been sent to ${registeredEmail}`);
                      }
                    } catch (e: any) {
                      notifyError('Resend Failed', e?.message || 'Could not resend OTP');
                    }
                  } : handleForgotPasswordRequest}
                  className="text-amber-400 hover:text-amber-300 disabled:text-slate-500 font-bold transition"
                >
                  {resendTimer > 0 ? `Resend OTP in ${resendTimer >= 60 ? `${Math.floor(resendTimer / 60)}:${String(resendTimer % 60).padStart(2, '0')}` : `${resendTimer}s`}` : 'Resend OTP'}
                </button>
                <button
                  type="button"
                  onClick={() => { setView('forgot'); setOtp(''); }}
                  className="text-slate-400 hover:text-slate-200 transition"
                >
                  Change Email
                </button>
              </div>
            </div>
          ) : view === 'new-password' ? (
            <>
              <div>
                <label className="block text-xs font-bold text-slate-300 mb-1">New Password</label>
                <div className="relative">
                  <input id="sr-modal-new-password" name="new-password" autoComplete="new-password" type={showPassword ? 'text' : 'password'} required minLength={8} placeholder="At least 8 characters" value={(newPassword ?? '')} onChange={(e) => setNewPassword(e.target.value)} className="w-full px-3 py-2.5 min-h-[44px] pr-10 rounded-xl bg-[#030a1a] border border-[#173b7d] text-base sm:text-sm text-white" />
                  <button type="button" onClick={() => setShowPassword(!showPassword)} className="sr-touch-target absolute right-1 top-0 h-full px-2 flex items-center text-slate-400 hover:text-amber-400">{showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}</button>
                </div>
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-300 mb-1">Confirm New Password</label>
                <input id="sr-modal-confirm-password" name="confirm-password" autoComplete="new-password" type={showPassword ? 'text' : 'password'} required minLength={8} placeholder="Repeat your new password" value={(confirmPassword ?? '')} onChange={(e) => setConfirmPassword(e.target.value)} className="w-full px-3 py-2.5 min-h-[44px] rounded-xl bg-[#030a1a] border border-[#173b7d] text-base sm:text-sm text-white" />
              </div>
            </>
          ) : (
            <>
              {!isLogin && view === 'auth' && (
                <div>
                  <label className="block text-xs font-bold text-slate-300 mb-1">Full Name</label>
                  <input id="sr-modal-name" name="name" autoComplete="name" type="text" required placeholder="Md. Rahman" value={(name ?? '')} onChange={(e) => setName(e.target.value)} className="w-full px-3 py-2.5 min-h-[44px] rounded-xl bg-[#030a1a] border border-[#173b7d] text-base sm:text-sm text-white" />
                </div>
              )}
              <div>
                <label className="block text-xs font-bold text-slate-300 mb-1">Email</label>
                <input id="sr-modal-email" name="email" autoComplete="username" type="email" required placeholder="yourmail@gmail.com" value={(email ?? '')} onChange={(e) => setEmail(e.target.value)} className="w-full px-3 py-2.5 min-h-[44px] rounded-xl bg-[#030a1a] border border-[#173b7d] text-base sm:text-sm text-white" />
              </div>
              {!isLogin && view === 'auth' && (
                <div>
                  <label className="block text-xs font-bold text-slate-300 mb-1">Phone Number</label>
                  <input id="sr-modal-phone" name="phone" autoComplete="tel" type="tel" required placeholder="+8801700000000" value={(phone ?? '')} onChange={(e) => setPhone(e.target.value)} className="w-full px-3 py-2.5 min-h-[44px] rounded-xl bg-[#030a1a] border border-[#173b7d] text-base sm:text-sm text-white" />
                  <p className="text-[10px] text-slate-500 mt-1">Use country code format. You can verify it from your profile.</p>
                </div>
              )}
              {view === 'auth' && (
                <>
                  <div>
                    <div className="flex items-center justify-between mb-1"><label className="block text-xs font-bold text-slate-300">Password</label>{isLogin && <button type="button" onClick={() => setView('forgot')} className="text-xs text-amber-400 font-bold hover:underline">Forgot Password?</button>}</div>
                    <div className="relative">
                      <input id="sr-modal-password" name="password" autoComplete={isLogin ? "current-password" : "new-password"} type={showPassword ? 'text' : 'password'} required placeholder="••••••••" value={(password ?? '')} onChange={(e) => setPassword(e.target.value)} className="w-full px-3 py-2.5 min-h-[44px] pr-10 rounded-xl bg-[#030a1a] border border-[#173b7d] text-base sm:text-sm text-white" />
                      <button type="button" onClick={() => setShowPassword(!showPassword)} className="sr-touch-target absolute right-1 top-0 h-full px-2 flex items-center text-slate-400 hover:text-amber-400">{showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}</button>
                    </div>
                  </div>
                  {isLogin && <label className="flex items-center space-x-2 text-xs text-slate-300 cursor-pointer"><input type="checkbox" checked={rememberMe} onChange={(e) => setRememberMe(e.target.checked)} className="accent-amber-400" /><span>Keep me signed in</span></label>}
                </>
              )}
            </>
          )}
          <button type="submit" disabled={loading} className="w-full py-3 rounded-xl bg-gradient-to-r from-amber-400 to-yellow-400 text-slate-950 font-black text-sm shadow-lg flex items-center justify-center space-x-2">
            <span>{loading ? 'Processing...' : view === 'forgot' ? 'Send OTP to Email' : view === 'otp' ? 'Verify OTP' : view === 'new-password' ? 'Save New Password' : (isLogin ? 'Sign In Now' : 'Register Now')}</span>
            <ArrowRight className="w-4 h-4" />
          </button>
        </form>

        <div className="text-center text-xs text-slate-400">
          {view === 'forgot' || view === 'otp' || view === 'new-password' ? (
            <button type="button" onClick={() => { setView('auth'); setIsLogin(true); }} className="text-amber-400 font-bold hover:underline">Back to Login</button>
          ) : (
            <button type="button" onClick={() => setIsLogin(!isLogin)} className="text-amber-400 font-bold hover:underline">
              {isLogin ? "Don't have an account? Register" : "Already have an account? Login"}
            </button>
          )}
        </div>
      </div>
    </div>
  );
}


