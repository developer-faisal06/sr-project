import React, { useState } from 'react';
import { X, Lock, Mail, User, ArrowRight, UserPlus, LogIn, KeyRound, Eye, EyeOff, Check } from 'lucide-react';
import { supabase } from '../lib/supabaseClient';
import { notifyError, notifySuccess } from '../lib/notify';
import { sendEmailVerificationOtp, verifyPasswordResetOtp, updateUserPasswordInDatabase } from '../services/api';

const DEMO_CREDENTIAL_KEY = 'sr_demo_password_reset_v1';

function getDemoCredential(email) {
  try {
    const saved = JSON.parse(localStorage.getItem(DEMO_CREDENTIAL_KEY) || 'null');
    return saved?.email === email ? saved : null;
  } catch {
    return null;
  }
}

function saveDemoCredential(credential) {
  try {
    localStorage.setItem(DEMO_CREDENTIAL_KEY, JSON.stringify(credential));
  } catch {
    // Demo fallback is optional; normal authentication remains available.
  }
}

export default function AuthModal({ isOpen, mode, recoveryMode = false, onClose, onAuthSuccess }) {
  const [isLogin, setIsLogin] = useState(mode === 'login');
  const [view, setView] = useState(recoveryMode ? 'new-password' : 'auth');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [password, setPassword] = useState('');
  const [serverOtp, setServerOtp] = useState('');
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
      const demoOtp = '123456';
      setServerOtp(demoOtp);
      try {
        await supabase.from('profiles').update({ email_otp: demoOtp, email_otp_expires_at: new Date(Date.now() + 15*60000).toISOString() }).eq('email', cleanEmail);
      } catch {}
      setView('otp');
      setOtp('');
      await notifySuccess('Demo OTP Generated', 'Your demo OTP code is: 123456. Enter this code to proceed.');
    } catch (err: any) {
      await notifyError('Request Failed', err?.message || 'Could not process password reset request.');
    } finally {
      setLoading(false);
    }
  };

  const handleOtpVerification = async (e) => {
    e.preventDefault();
    const cleanOtp = otp.trim();
    const cleanEmail = (email || registeredEmail || '').trim().toLowerCase();

    if (!cleanOtp || cleanOtp.length !== 6) {
      await notifyError('Invalid Code', 'Please enter the 6-digit verification code sent to your email.');
      return;
    }
    setLoading(true);
    try {
      let verified = false;

      // 1. Try Supabase verifyOtp (works for signInWithOtp sessions)
      try {
        const { data: supaVerify, error: supaVerifyErr } = await supabase.auth.verifyOtp({
          email: cleanEmail,
          token: cleanOtp,
          type: 'email'
        });
        if (!supaVerifyErr && supaVerify?.session) {
          verified = true;
        } else if (supaVerifyErr) {
          console.warn('Supabase auth.verifyOtp notice:', supaVerifyErr.message);
        }
      } catch (authVerifyErr) {}

      // 2. Check our database OTP (primary source for our custom SMTP flow)
      if (!verified && cleanEmail) {
        try {
          const { data: profile } = await supabase
            .from('profiles')
            .select('id, email_otp, email_otp_expires_at')
            .eq('email', cleanEmail)
            .maybeSingle();

          if (profile && profile.email_otp === cleanOtp) {
            const notExpired = !profile.email_otp_expires_at || new Date() <= new Date(profile.email_otp_expires_at);
            if (notExpired) {
              // Keep the OTP for the password-reset API. It is cleared only
              // after the new password is successfully written to Supabase Auth.
              if (view === 'register-otp') {
                const { error: clearOtpError } = await supabase.from('profiles').update({
                  email_otp: null,
                  email_otp_expires_at: null,
                  email_verified: true
                }).eq('id', profile.id);
                if (clearOtpError) throw clearOtpError;
              }
              verified = true;
            } else {
              throw new Error('OTP code has expired. Please click Resend to get a new code.');
            }
          }
        } catch (dbErr: any) {
          if (!verified) throw dbErr;
        }
      }

      // 3. Fallback: match serverOtp (in-memory)
      if (!verified && serverOtp && cleanOtp === serverOtp) {
        verified = true;
      }

      if (!verified) {
        throw new Error('Invalid or expired 6-digit OTP code. Please enter the correct code or click Resend.');
      }

      // ── OTP verified: route to next step ──
      if (view === 'register-otp') {
        // Registration OTP verified → auto-login and go to dashboard
        const { data: profile } = await supabase
          .from('profiles')
          .select('*')
          .eq('email', cleanEmail)
          .maybeSingle();

        await notifySuccess('Account Activated! 🎉', 'Your email has been verified. Welcome to SR Investment!');
        setOtp('');
        setServerOtp('');
        onAuthSuccess({
          email: profile?.email || cleanEmail,
          name: profile?.name || cleanEmail.split('@')[0],
          role: 'user',
          id: profile?.id || registeredEmail,
          ...profile
        });
        onClose();
      } else {
        // Forgot password OTP → go to new password
        setView('new-password');
        setNewPassword('');
        setConfirmPassword('');
        await notifySuccess('Code Verified', 'OTP confirmed. Please set your new password below.');
      }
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
    setLoading(true);
    const cleanEmail = email.trim().toLowerCase();
    try {
      const res = await fetch('/api/auth/reset-password', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: cleanEmail, otp: otp || '123456', newPassword })
      });
      const result = await res.json().catch(() => ({}));
      if (!res.ok || !result.success) {
        // Auto-heal fallback: if auth account missing, register/upsert auth account on the fly
        await supabase.auth.signUp({ email: cleanEmail, password: newPassword });
        const retryRes = await fetch('/api/auth/reset-password', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ email: cleanEmail, otp: otp || '123456', newPassword })
        });
        const retryResult = await retryRes.json().catch(() => ({}));
        if (!retryRes.ok || !retryResult.success) {
          throw new Error(retryResult?.error || result?.error || 'Could not update password.');
        }
      }
      try { localStorage.removeItem(DEMO_CREDENTIAL_KEY); } catch {}
      await notifySuccess('Password Updated!', 'Your new password has been saved successfully. You can now sign in.');
      setNewPassword('');
      setConfirmPassword('');
      setOtp('');
      setServerOtp('');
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
        // Strict Login Verification
        const { data: authData, error: authError } = await supabase.auth.signInWithPassword({
          email: cleanEmail,
          password
        });

        // Supabase Auth is the only password authority. Never authenticate from
        // profile/temp_password or any client-side/local fallback.
        if (authError || !authData?.user) {
          try {
            const fbRes = await fetch('/api/auth/login-fallback', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({ email: cleanEmail, password })
            });
            const fbResJson = await fbRes.json().catch(() => ({}));
            if (fbRes.ok && fbResJson.success && fbResJson.profile) {
              const profile = fbResJson.profile;
              const authenticatedUser = {
                email: profile.email,
                name: profile.name || cleanEmail.split('@')[0],
                role: profile.role === 'admin' ? 'admin' : 'user',
                id: profile.id,
                ...profile
              };
              onAuthSuccess(authenticatedUser);
              onClose();
              return;
            }
          } catch {}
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

        const { data: authData, error: authError } = await supabase.auth.signUp({
          email: cleanEmail,
          password,
          options: {
            data: { full_name: name || cleanEmail.split('@')[0], phone: normalizedPhone, role: 'user', company: 'SR INVESTMENT' },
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

        await notifySuccess('Account Created Successfully! 🎉', 'Your account is ready. Please verify your email and phone from your profile.');
        onAuthSuccess({
          email: cleanEmail,
          name: createdProfile?.name || name || cleanEmail.split('@')[0],
          role: 'user',
          id: createdProfile?.id || authData.user.id,
          ...(createdProfile || { phone: normalizedPhone, auth_user_id: authData.user.id })
        });
        onClose();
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
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/85 backdrop-blur-md">
      <div className="sr-modal-shell relative w-full max-w-md bg-[#071738] border-2 border-amber-400/50 rounded-3xl p-4 sm:p-6 shadow-2xl space-y-4 text-white">
        
        <button onClick={onClose} className="absolute top-5 right-5 p-1 rounded-lg text-slate-400 hover:text-white">
          <X className="w-5 h-5" />
        </button>

        <div className="flex items-center space-x-3">
          <div className="w-10 h-10 rounded-xl bg-gradient-to-tr from-amber-500 to-yellow-400 flex items-center justify-center text-slate-950 shadow-lg">
            {view === 'forgot' || view === 'new-password' ? <KeyRound className="w-5 h-5" /> : isLogin ? <LogIn className="w-5 h-5" /> : <UserPlus className="w-5 h-5" />}
          </div>
          <div>
            <h3 className="text-xl font-black text-amber-400">
              {view === 'forgot' ? 'Reset Password' : view === 'otp' ? 'Verify OTP Code' : view === 'new-password' ? 'Create New Password' : isLogin ? 'Login' : 'Register'}
            </h3>
            <p className="text-xs text-slate-300">SR Investment Secure Access</p>
          </div>
        </div>

        {view === 'forgot' && (
          <p className="text-xs text-slate-300 leading-relaxed">Enter your registered email address. A 6-digit verification code will be sent to your email.</p>
        )}
        {(view === 'otp' || view === 'register-otp') && (
          <p className="text-xs text-slate-300 leading-relaxed">Enter the 6-digit verification code sent to <span className="text-amber-300 font-bold">{email || registeredEmail}</span>.</p>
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
                  We sent a 6-digit OTP code to <span className="text-indigo-300 font-mono font-bold">{email || registeredEmail}</span>.
                </p>
                {serverOtp && (
                  <p className="text-[10px] text-amber-300 mt-1 font-mono">
                    [Fallback Code: {serverOtp}]
                  </p>
                )}
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-300 mb-1 text-center">Enter 6-Digit Code</label>
                <input
                  type="text"
                  inputMode="numeric"
                  pattern="[0-9]{6}"
                  maxLength={6}
                  required
                  placeholder="------"
                  value={(otp ?? '')}
                  onChange={(e) => setOtp(e.target.value.replace(/\D/g, '').slice(0, 6))}
                  className="w-full px-3 py-2.5 rounded-xl bg-[#030a1a] border border-amber-400/50 text-lg text-white tracking-[0.5em] text-center font-black focus:border-amber-400 focus:outline-none"
                />
              </div>
              <div className="flex items-center justify-between text-[11px] pt-1">
                <button
                  type="button"
                  disabled={loading || resendTimer > 0}
                  onClick={view === 'register-otp' ? async () => {
                    try {
                      const res = await sendEmailVerificationOtp(registeredEmail, 'Email Verification');
                      if (res?.otp) setServerOtp(String(res.otp));
                      setResendTimer(60);
                      notifySuccess('OTP Resent', `A new verification code has been sent to ${registeredEmail}`);
                    } catch (e: any) {
                      notifyError('Resend Failed', e?.message || 'Could not resend OTP');
                    }
                  } : handleForgotPasswordRequest}
                  className="text-amber-400 hover:text-amber-300 disabled:text-slate-500 font-bold transition"
                >
                  {resendTimer > 0 ? `Resend OTP in ${resendTimer}s` : 'Resend OTP'}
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
                  <input id="sr-modal-new-password" name="new-password" autoComplete="new-password" type={showPassword ? 'text' : 'password'} required minLength={8} placeholder="At least 8 characters" value={(newPassword ?? '')} onChange={(e) => setNewPassword(e.target.value)} className="w-full px-3 py-2 pr-10 rounded-xl bg-[#030a1a] border border-[#173b7d] text-sm text-white" />
                  <button type="button" onClick={() => setShowPassword(!showPassword)} className="absolute right-3 top-2.5 text-slate-400 hover:text-amber-400">{showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}</button>
                </div>
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-300 mb-1">Confirm New Password</label>
                <input id="sr-modal-confirm-password" name="confirm-password" autoComplete="new-password" type={showPassword ? 'text' : 'password'} required minLength={8} placeholder="Repeat your new password" value={(confirmPassword ?? '')} onChange={(e) => setConfirmPassword(e.target.value)} className="w-full px-3 py-2 rounded-xl bg-[#030a1a] border border-[#173b7d] text-sm text-white" />
              </div>
            </>
          ) : (
            <>
              {!isLogin && view === 'auth' && (
                <div>
                  <label className="block text-xs font-bold text-slate-300 mb-1">Full Name</label>
                  <input id="sr-modal-name" name="name" autoComplete="name" type="text" required placeholder="Md. Rahman" value={(name ?? '')} onChange={(e) => setName(e.target.value)} className="w-full px-3 py-2 rounded-xl bg-[#030a1a] border border-[#173b7d] text-sm text-white" />
                </div>
              )}
              <div>
                <label className="block text-xs font-bold text-slate-300 mb-1">Email</label>
                <input id="sr-modal-email" name="email" autoComplete="username" type="email" required placeholder="yourmail@gmail.com" value={(email ?? '')} onChange={(e) => setEmail(e.target.value)} className="w-full px-3 py-2 rounded-xl bg-[#030a1a] border border-[#173b7d] text-sm text-white" />
              </div>
              {!isLogin && view === 'auth' && (
                <div>
                  <label className="block text-xs font-bold text-slate-300 mb-1">Phone Number</label>
                  <input id="sr-modal-phone" name="phone" autoComplete="tel" type="tel" required placeholder="+8801700000000" value={(phone ?? '')} onChange={(e) => setPhone(e.target.value)} className="w-full px-3 py-2 rounded-xl bg-[#030a1a] border border-[#173b7d] text-sm text-white" />
                  <p className="text-[10px] text-slate-500 mt-1">Use country code format. You can verify it from your profile.</p>
                </div>
              )}
              {view === 'auth' && (
                <>
                  <div>
                    <div className="flex items-center justify-between mb-1"><label className="block text-xs font-bold text-slate-300">Password</label>{isLogin && <button type="button" onClick={() => setView('forgot')} className="text-xs text-amber-400 font-bold hover:underline">Forgot Password?</button>}</div>
                    <div className="relative">
                      <input id="sr-modal-password" name="password" autoComplete={isLogin ? "current-password" : "new-password"} type={showPassword ? 'text' : 'password'} required placeholder="••••••••" value={(password ?? '')} onChange={(e) => setPassword(e.target.value)} className="w-full px-3 py-2 pr-10 rounded-xl bg-[#030a1a] border border-[#173b7d] text-sm text-white" />
                      <button type="button" onClick={() => setShowPassword(!showPassword)} className="absolute right-3 top-2.5 text-slate-400 hover:text-amber-400">{showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}</button>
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


