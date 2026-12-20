import React, { useState } from 'react';
import { useAuth } from '../../shared/context/AuthContext';
import { ROUTES, navigateTo, getRoleDefaultRoute } from '../../utils/routes';

export const LoginForm = ({ onNavigateRegister, onSuccess, initialUsername = '' }) => {
  const { login, sendEmailOtp, loginWithEmailOtp, loading, showToast } = useAuth();
  const [selectedRole, setSelectedRole] = useState('patient');
  const [authMethod, setAuthMethod] = useState('password'); // 'password' | 'otp'
  const [email, setEmail] = useState(initialUsername.includes('@') ? initialUsername : '');
  const [password, setPassword] = useState('');
  const [otpCode, setOtpCode] = useState('');
  const [otpSent, setOtpSent] = useState(false);
  const [sendingOtp, setSendingOtp] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [authError, setAuthError] = useState(null);

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!email) return;
    setAuthError(null);

    try {
      let userData;
      if (authMethod === 'otp') {
        if (!otpSent) {
          setSendingOtp(true);
          await sendEmailOtp(email);
          setOtpSent(true);
          setSendingOtp(false);
          return;
        }
        userData = await loginWithEmailOtp(email, otpCode);
      } else {
        userData = await login(email, password);
      }

      const userRole = userData?.role || selectedRole;
      const targetRoute = getRoleDefaultRoute(userRole);
      if (onSuccess) {
        onSuccess(targetRoute);
      } else {
        navigateTo(targetRoute);
      }
    } catch (err) {
      setSendingOtp(false);
      setAuthError({
        code: err.errorCode || 'AUTH_ERROR',
        message: err.message || 'Login failed. Please check your credentials.',
      });
    }
  };

  const handleRoleSelect = (role) => {
    setSelectedRole(role);
    setAuthError(null);
  };

  return (
    <div className="w-full max-w-md mx-auto bg-white dark:bg-[#161F30] p-6 rounded-3xl border border-stone-200 dark:border-slate-800 shadow-xl font-sans transition-colors">
      <div className="text-center mb-5">
        <h2 className="text-2xl font-extrabold text-stone-900 dark:text-white tracking-tight mb-1">
          Swasthya Sanchar AI
        </h2>
        <p className="text-xs font-semibold text-[#0F766E] dark:text-teal-300 uppercase tracking-wider mb-2">
          AWS Amplify Gen 3 Auth
        </p>
        <p className="text-xs text-stone-600 dark:text-slate-300">
          Access your rural healthcare communication portal
        </p>
      </div>

      {/* 4 Role Selector Tabs */}
      <div className="grid grid-cols-4 gap-1.5 bg-stone-100 dark:bg-slate-900 p-1.5 rounded-2xl mb-4 border border-stone-200 dark:border-slate-800">
        {[
          { id: 'patient', label: '👵 Patient' },
          { id: 'healthcare_worker', label: '👩‍⚕️ ASHA' },
          { id: 'doctor', label: '👨‍⚕️ Doctor' },
          { id: 'caregiver', label: '👨‍👩‍👧 Caregiver' },
        ].map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => handleRoleSelect(tab.id)}
            className={`py-2 px-1 rounded-xl text-[11px] font-black transition-all cursor-pointer text-center ${
              selectedRole === tab.id
                ? 'bg-[#0B4F42] dark:bg-teal-600 text-white shadow-sm'
                : 'text-stone-600 dark:text-slate-400 hover:text-stone-900 dark:hover:text-white'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {/* Auth Mode Toggle: Password vs Email OTP */}
      <div className="flex gap-1.5 bg-stone-100 dark:bg-slate-900 p-1 rounded-xl mb-5 border border-stone-200 dark:border-slate-800 text-xs font-bold">
        <button
          type="button"
          onClick={() => {
            setAuthMethod('password');
            setAuthError(null);
          }}
          className={`flex-1 py-1.5 rounded-lg cursor-pointer transition ${
            authMethod === 'password'
              ? 'bg-white dark:bg-slate-800 text-stone-900 dark:text-white shadow-xs'
              : 'text-stone-500'
          }`}
        >
          Email &amp; Password
        </button>
        <button
          type="button"
          onClick={() => {
            setAuthMethod('otp');
            setAuthError(null);
          }}
          className={`flex-1 py-1.5 rounded-lg cursor-pointer transition ${
            authMethod === 'otp'
              ? 'bg-white dark:bg-slate-800 text-stone-900 dark:text-white shadow-xs'
              : 'text-stone-500'
          }`}
        >
          Email OTP (Code)
        </button>
      </div>

      {authError && (
        <div className="bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-800/50 p-3.5 rounded-2xl mb-4 text-xs text-red-700 dark:text-red-300 flex items-center gap-2">
          <span>⚠️</span>
          <span>{authError.message}</span>
        </div>
      )}

      <form onSubmit={handleSubmit} className="space-y-4">
        <div>
          <label className="block text-xs font-bold text-stone-800 dark:text-slate-200 mb-1.5">
            Email Address <span className="text-red-500">*</span>
          </label>
          <input
            type="email"
            className="w-full bg-white dark:bg-slate-800 border border-stone-300 dark:border-slate-700 text-stone-900 dark:text-white text-sm rounded-xl px-4 py-3 outline-none focus:border-[#0F766E] focus:ring-2 focus:ring-[#0F766E]/20"
            placeholder="e.g. ramesh@example.com"
            value={email}
            onChange={(e) => {
              setEmail(e.target.value);
              if (authError) setAuthError(null);
            }}
            required
          />
        </div>

        {authMethod === 'password' ? (
          <div>
            <div className="flex justify-between items-center mb-1.5">
              <label className="text-xs font-bold text-stone-800 dark:text-slate-200">
                Password <span className="text-red-500">*</span>
              </label>
              <button
                type="button"
                onClick={() => setShowPassword(!showPassword)}
                className="text-xs font-bold text-[#0F766E] dark:text-teal-300 cursor-pointer"
              >
                {showPassword ? 'Hide' : 'Show'}
              </button>
            </div>
            <input
              type={showPassword ? 'text' : 'password'}
              className="w-full bg-white dark:bg-slate-800 border border-stone-300 dark:border-slate-700 text-stone-900 dark:text-white text-sm rounded-xl px-4 py-3 outline-none focus:border-[#0F766E] focus:ring-2 focus:ring-[#0F766E]/20"
              placeholder="••••••••••••"
              value={password}
              onChange={(e) => {
                setPassword(e.target.value);
                if (authError) setAuthError(null);
              }}
              required
            />
          </div>
        ) : (
          otpSent && (
            <div>
              <label className="block text-xs font-bold text-stone-800 dark:text-slate-200 mb-1.5">
                Enter Verification Code <span className="text-red-500">*</span>
              </label>
              <input
                type="text"
                className="w-full bg-white dark:bg-slate-800 border border-stone-300 dark:border-slate-700 text-stone-900 dark:text-white text-sm rounded-xl px-4 py-3 outline-none focus:border-[#0F766E] tracking-widest font-mono"
                placeholder="6-digit OTP from email"
                value={otpCode}
                onChange={(e) => setOtpCode(e.target.value)}
                required
              />
              <button
                type="button"
                onClick={() => sendEmailOtp(email).catch((err) => showToast(err.message, 'error'))}
                className="mt-1.5 text-[11px] font-bold text-[#0F766E] hover:underline cursor-pointer"
              >
                Resend code
              </button>
            </div>
          )
        )}

        <button
          type="submit"
          disabled={loading || sendingOtp}
          className="w-full bg-[#0B4F42] hover:bg-[#07362d] dark:bg-teal-600 dark:hover:bg-teal-500 text-white font-bold text-sm py-3.5 rounded-xl shadow-md transition-all cursor-pointer disabled:opacity-50 mt-2"
        >
          {loading || sendingOtp
            ? 'Authenticating...'
            : authMethod === 'otp'
            ? otpSent
              ? 'Verify OTP & Sign In →'
              : 'Send Email OTP Code →'
            : 'Sign In with Amplify Auth →'}
        </button>
      </form>

      <div className="text-center mt-6 text-xs text-stone-600 dark:text-slate-400">
        Don&apos;t have an account?{' '}
        <button
          type="button"
          onClick={() => {
            if (onNavigateRegister) onNavigateRegister(email);
            else navigateTo(ROUTES.AUTH.REGISTER);
          }}
          className="font-bold text-[#0F766E] dark:text-teal-300 cursor-pointer underline"
        >
          Create Account
        </button>
      </div>
    </div>
  );
};

export default LoginForm;
