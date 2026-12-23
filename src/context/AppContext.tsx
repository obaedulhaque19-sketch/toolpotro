import React, { createContext, useContext, useEffect, useState } from 'react';
import {
  onAuthStateChanged,
  signInWithPopup,
  signInWithEmailAndPassword,
  signOut,
  type User,
} from 'firebase/auth';
import { doc, getDoc } from 'firebase/firestore';
import { auth, db, googleProvider, OWNER_EMAILS } from '../lib/firebase';
import { translations, type Translations } from '../i18n/translations';
import type { Language, StaffRole } from '../types';

type Theme = 'light' | 'dark';

interface AppContextValue {
  language: Language;
  setLanguage: (lang: Language) => void;
  t: Translations;
  theme: Theme;
  toggleTheme: () => void;
  user: User | null;
  isAdmin: boolean;
  isOwner: boolean;
  staffRole: StaffRole | null;
  authLoading: boolean;
  signInWithGoogle: () => Promise<void>;
  signInWithEmail: (email: string, password: string) => Promise<void>;
  logout: () => Promise<void>;
}

const AppContext = createContext<AppContextValue | undefined>(undefined);

export function AppProvider({ children }: { children: React.ReactNode }) {
  const [language, setLanguageState] = useState<Language>(() => {
    const saved = localStorage.getItem('toolpotro_lang');
    return saved === 'en' || saved === 'hi' || saved === 'bn' ? saved : 'bn';
  });

  const [theme, setTheme] = useState<Theme>(() => {
    const saved = localStorage.getItem('toolpotro_theme');
    return saved === 'dark' || saved === 'light' ? saved : 'light';
  });

  const [user, setUser] = useState<User | null>(null);
  const [isAdmin, setIsAdmin] = useState(false);
  const [staffRole, setStaffRole] = useState<StaffRole | null>(null);
  const [authLoading, setAuthLoading] = useState(true);

  useEffect(() => {
    const root = document.documentElement;
    if (theme === 'dark') {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
    localStorage.setItem('toolpotro_theme', theme);
  }, [theme]);

  const setLanguage = (lang: Language) => {
    setLanguageState(lang);
    localStorage.setItem('toolpotro_lang', lang);
  };

  const toggleTheme = () => {
    setTheme((prev) => (prev === 'dark' ? 'light' : 'dark'));
  };

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (currentUser) => {
      setUser(currentUser);
      if (currentUser) {
        const email = (currentUser.email || '').toLowerCase();
        if (currentUser.emailVerified && OWNER_EMAILS.includes(email)) {
          setIsAdmin(true);
          setStaffRole('owner');
        } else {
          try {
            const tokenResult = await currentUser.getIdTokenResult();
            const isPasswordLogin = tokenResult.signInProvider === 'password';
            if (!isPasswordLogin) {
              // Moderators MUST sign in with Email/Password (Google Sign-In blocked)
              setIsAdmin(false);
              setStaffRole(null);
            } else {
              const adminDoc = await getDoc(doc(db, 'admins', currentUser.uid));
              const data = adminDoc.data();
              if (adminDoc.exists() && data?.role === 'moderator' && data?.active === true) {
                setIsAdmin(true);
                setStaffRole('moderator');
              } else {
                setIsAdmin(false);
                setStaffRole(null);
              }
            }
          } catch {
            setIsAdmin(false);
            setStaffRole(null);
          }
        }
      } else {
        setIsAdmin(false);
        setStaffRole(null);
      }
      setAuthLoading(false);
    });
    return () => unsubscribe();
  }, []);

  const signInWithGoogle = async () => {
    await signInWithPopup(auth, googleProvider);
  };

  const signInWithEmail = async (email: string, password: string) => {
    await signInWithEmailAndPassword(auth, email, password);
  };

  const logout = async () => {
    await signOut(auth);
  };

  return (
    <AppContext.Provider
      value={{
        language,
        setLanguage,
        t: translations[language],
        theme,
        toggleTheme,
        user,
        isAdmin,
        isOwner: staffRole === 'owner',
        staffRole,
        authLoading,
        signInWithGoogle,
        signInWithEmail,
        logout,
      }}
    >
      {children}
    </AppContext.Provider>
  );
}

export function useApp() {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error('useApp must be used inside AppProvider');
  return ctx;
}
