import React, { createContext, useState, useEffect, useContext } from 'react';
import { api } from '../../services/api';
import { getAmplifyClient } from '../../services/amplifyClient';

const AuthContext = createContext();

export const LANGUAGES = [
  { code: 'hi', name: 'Hindi', native: 'हिन्दी', flag: '🇮🇳' },
  { code: 'kn', name: 'Kannada', native: 'ಕನ್ನಡ', flag: '🇮🇳' },
  { code: 'te', name: 'Telugu', native: 'తెలుగు', flag: '🇮🇳' },
  { code: 'ta', name: 'Tamil', native: 'தமிழ்', flag: '🇮🇳' },
  { code: 'ml', name: 'Malayalam', native: 'മലയാളം', flag: '🇮🇳' },
  { code: 'mr', name: 'Marathi', native: 'मराठी', flag: '🇮🇳' },
  { code: 'bn', name: 'Bengali', native: 'বাংলা', flag: '🇮🇳' },
  { code: 'gu', name: 'Gujarati', native: 'ગુજરાતી', flag: '🇮🇳' },
  { code: 'pa', name: 'Punjabi', native: 'ਪੰਜਾਬੀ', flag: '🇮🇳' },
  { code: 'or', name: 'Odia', native: 'ଓଡ଼ିଆ', flag: '🇮🇳' },
  { code: 'ur', name: 'Urdu', native: 'اردو', flag: '🇮🇳' },
  { code: 'as', name: 'Assamese', native: 'অসমীয়া', flag: '🇮🇳' },
  { code: 'mai', name: 'Maithili', native: 'मैथिली', flag: '🇮🇳' },
  { code: 'sa', name: 'Sanskrit', native: 'संस्कृतम्', flag: '🇮🇳' },
  { code: 'sat', name: 'Santali', native: 'ᱥᱟᱱᱛᱟᱲᱤ', flag: '🇮🇳' },
  { code: 'ks', name: 'Kashmiri', native: 'کٲشُر', flag: '🇮🇳' },
  { code: 'ne', name: 'Nepali', native: 'नेपाली', flag: '🇮🇳' },
  { code: 'kok', name: 'Konkani', native: 'कोंकणी', flag: '🇮🇳' },
  { code: 'sd', name: 'Sindhi', native: 'سنڌي', flag: '🇮🇳' },
  { code: 'doi', name: 'Dogri', native: 'डोगरी', flag: '🇮🇳' },
  { code: 'brx', name: 'Bodo', native: 'बड़ो', flag: '🇮🇳' },
  { code: 'mni', name: 'Manipuri', native: 'মৈতৈলোন্', flag: '🇮🇳' },
  { code: 'en', name: 'English', native: 'English', flag: '🇬🇧' },
];

export const AuthProvider = ({ children }) => {
  const [user, setUser] = useState(null);
  const [token, setToken] = useState(null);
  const [loading, setLoading] = useState(true);
  const [currentLang, setCurrentLang] = useState(localStorage.getItem('app_lang') || 'hi');
  const [theme, setTheme] = useState(localStorage.getItem('swasthya_theme') || 'light');
  const [toast, setToast] = useState(null);
  const [backendHealthy, setBackendHealthy] = useState(false);
  const [largeText, setLargeText] = useState(localStorage.getItem('swasthya_large_text') === 'true');
  const [highContrast, setHighContrast] = useState(localStorage.getItem('swasthya_high_contrast') === 'true');
  const [voiceReminders, setVoiceReminders] = useState(localStorage.getItem('swasthya_voice_reminders') !== 'false');

  useEffect(() => {
    if (theme === 'dark') document.documentElement.classList.add('dark');
    else document.documentElement.classList.remove('dark');
    localStorage.setItem('swasthya_theme', theme);
  }, [theme]);

  useEffect(() => {
    if (largeText) document.documentElement.classList.add('large-text-mode');
    else document.documentElement.classList.remove('large-text-mode');
    localStorage.setItem('swasthya_large_text', largeText);
  }, [largeText]);

  useEffect(() => {
    if (highContrast) document.documentElement.classList.add('high-contrast-mode');
    else document.documentElement.classList.remove('high-contrast-mode');
    localStorage.setItem('swasthya_high_contrast', highContrast);
  }, [highContrast]);

  useEffect(() => {
    localStorage.setItem('swasthya_voice_reminders', voiceReminders);
  }, [voiceReminders]);

  const showToast = (message, type = 'info') => {
    setToast({ message, type });
    setTimeout(() => setToast(null), 4000);
  };

  const toggleTheme = () => {
    const nextTheme = theme === 'light' ? 'dark' : 'light';
    setTheme(nextTheme);
    showToast(`Theme changed to ${nextTheme === 'dark' ? 'Dark' : 'Light'} Mode`, 'info');
  };

  const toggleLargeText = () => {
    const next = !largeText;
    setLargeText(next);
    showToast(next ? 'Large Text Mode Activated 🔍' : 'Standard Text Size Restored', 'info');
  };

  const toggleHighContrast = () => {
    const next = !highContrast;
    setHighContrast(next);
    showToast(next ? 'High Contrast Mode Activated 👁️' : 'Standard Contrast Restored', 'info');
  };

  const toggleVoiceReminders = () => {
    const next = !voiceReminders;
    setVoiceReminders(next);
    showToast(next ? 'Voice Reminders Enabled 🔊' : 'Voice Reminders Disabled 🔇', 'info');
  };

  const checkHealth = async () => {
    try {
      const res = await api.healthCheck();
      setBackendHealthy(Boolean(res && (res.status === 'healthy' || res.status === 'ok')));
    } catch {
      setBackendHealthy(false);
    }
  };

  const refreshProfile = async () => {
    try {
      const profileData = await api.getProfile();
      if (profileData) {
        profileData.role = profileData.profile?.role || profileData.role || 'patient';
        setUser(profileData);
        if (profileData?.profile?.preferred_language) {
          setCurrentLang(profileData.profile.preferred_language);
          localStorage.setItem('app_lang', profileData.profile.preferred_language);
        }
      }
      return profileData;
    } catch {
      return null;
    }
  };

  useEffect(() => {
    checkHealth();

    const handleSessionExpired = () => {
      setToken(null);
      setUser(null);
      showToast('Session expired. Please sign in again.', 'error');
    };
    window.addEventListener('auth:session_expired', handleSessionExpired);

    const initAuth = async () => {
      try {
        const amplify = await getAmplifyClient();
        const { data } = await amplify.auth.getSession();
        if (data?.session?.user) {
          setToken(data.session.access_token || 'amplify-cookie');
          await refreshProfile();
        }
      } catch {
        // signed out
      } finally {
        setLoading(false);
      }
    };
    initAuth();

    return () => window.removeEventListener('auth:session_expired', handleSessionExpired);
  }, []);

  const login = async (email, password) => {
    setLoading(true);
    try {
      const amplify = await getAmplifyClient();
      const { data, error } = await amplify.auth.signIn.email({
        email: email.trim(),
        password,
      });

      if (error) {
        const err = new Error(
          error.code === 'INVALID_EMAIL_OR_PASSWORD'
            ? 'Invalid email or password.'
            : error.message || 'Sign in failed.'
        );
        err.errorCode = error.code;
        throw err;
      }

      setToken(data?.session?.access_token || 'amplify-cookie');
      const userData = await refreshProfile();
      showToast(
        `Welcome back, ${userData?.first_name || userData?.username || email}!`,
        'success'
      );
      setLoading(false);
      return userData;
    } catch (err) {
      setLoading(false);
      showToast(err.message || 'Login failed. Check credentials.', 'error');
      throw err;
    }
  };

  const sendEmailOtp = async (email) => {
    const amplify = await getAmplifyClient();
    const { error } = await amplify.auth.emailOtp.sendVerificationOtp({
      email: email.trim(),
    });
    if (error) {
      throw new Error(error.message || 'Could not send Email OTP.');
    }
    showToast(`Verification code sent to ${email.trim()}`, 'success');
    return true;
  };

  const loginWithEmailOtp = async (email, otp) => {
    setLoading(true);
    try {
      const amplify = await getAmplifyClient();
      const { data, error } = await amplify.auth.signIn.emailOtp({
        email: email.trim(),
        otp: otp.trim(),
      });
      if (error) {
        throw new Error(error.message || 'Invalid or expired OTP code.');
      }
      setToken(data?.session?.access_token || 'amplify-cookie');
      const userData = await refreshProfile();
      showToast(
        `Signed in via Email OTP as ${userData?.first_name || email}!`,
        'success'
      );
      setLoading(false);
      return userData;
    } catch (err) {
      setLoading(false);
      showToast(err.message || 'OTP verification failed.', 'error');
      throw err;
    }
  };

  const register = async (userData) => {
    setLoading(true);
    try {
      const amplify = await getAmplifyClient();
      const fullName =
        `${userData.first_name || ''} ${userData.last_name || ''}`.trim() ||
        userData.username ||
        userData.email;

      const { data, error } = await amplify.auth.signUp.email({
        email: userData.email.trim(),
        password: userData.password,
        name: fullName,
      });

      if (error) {
        const err = new Error(error.message || 'Registration failed.');
        err.errorCode = error.code;
        throw err;
      }

      if (!data?.session) {
        const signInRes = await amplify.auth.signIn.email({
          email: userData.email.trim(),
          password: userData.password,
        });
        if (signInRes.error) {
          throw new Error(signInRes.error.message || 'Account created; please sign in.');
        }
      }

      await api.syncProfile(userData);
      // Sign out immediately after profile sync so the user signs in explicitly on /login
      await amplify.auth.signOut();
      setToken(null);
      setUser(null);

      setLoading(false);
      showToast(`Account created! Please sign in, ${fullName}.`, 'success');
      return { email: userData.email.trim(), role: userData.role || 'patient' };
    } catch (err) {
      setLoading(false);
      showToast(err.message || 'Registration failed.', 'error');
      throw err;
    }
  };

  const logout = async () => {
    try {
      const amplify = await getAmplifyClient();
      await amplify.auth.signOut();
      await api.logout();
    } catch {
      // ignore
    }
    setToken(null);
    setUser(null);
    showToast('Logged out successfully.', 'info');
  };

  const updateLanguage = (code) => {
    setCurrentLang(code);
    localStorage.setItem('app_lang', code);
    if (user && token) {
      api
        .updateProfile({ preferred_language: code })
        .then(async () => {
          await refreshProfile();
          showToast(`Language updated to ${LANGUAGES.find((l) => l.code === code)?.name}`, 'info');
        })
        .catch(() => {});
    }
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        token,
        loading,
        currentLang,
        theme,
        toggleTheme,
        largeText,
        highContrast,
        voiceReminders,
        toggleLargeText,
        toggleHighContrast,
        toggleVoiceReminders,
        toast,
        backendHealthy,
        login,
        sendEmailOtp,
        loginWithEmailOtp,
        register,
        logout,
        isImpersonating: false,
        impersonateUser: async () => null,
        exitImpersonation: async () => null,
        refreshProfile,
        updateLanguage,
        showToast,
        checkHealth,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = () => useContext(AuthContext);
