import {
  useState,
  useEffect,
  createContext,
  useContext,
  ReactNode,
} from "react";
import { User, Session } from "@supabase/supabase-js";
import { supabase } from "@/integrations/supabase/client";
import { useQueryClient } from "@tanstack/react-query";
import { useToast } from "@/hooks/use-toast";

interface AuthContextType {
  user: User | null;
  session: Session | null;
  loading: boolean;
  recovery: boolean;
  signUp: (
    email: string,
    password: string,
    metadata?: { first_name?: string; last_name?: string; company?: string },
  ) => Promise<{ error: Error | null; confirmEmail?: boolean }>;
  signIn: (email: string, password: string) => Promise<{ error: Error | null }>;
  signInWithGoogle: () => Promise<{ error: Error | null }>;
  signOut: () => Promise<boolean>;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export const AuthProvider = ({ children }: { children: ReactNode }) => {
  const [user, setUser] = useState<User | null>(null);
  const [session, setSession] = useState<Session | null>(null);
  const [loading, setLoading] = useState(true);
  const { toast } = useToast();

  const client = useQueryClient();
  const [recovery, setRecovery] = useState(false);
  useEffect(() => {
    let priorUser: string | undefined;
    let lastSession: Session | null = null;
    // Supabase emits INITIAL_SESSION after callback processing. Avoid a second,
    // racing session read on account changes or sign-out.
    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((event, next) => {
      const id = next?.user?.id;
      if (
        !id ||
        priorUser !== id ||
        (event === "SIGNED_IN" &&
          lastSession?.access_token !== next?.access_token)
      ) {
        client.clear();
        setRecovery(false);
      }
      if (event === "SIGNED_OUT" && priorUser) {
        try {
          sessionStorage.removeItem("zerograph.selectedOrg." + priorUser);
        } catch {
          // The browser may block session storage.
        }
      }
      if (event === "PASSWORD_RECOVERY") setRecovery(true);
      priorUser = id;
      lastSession = next;
      setSession(next);
      setUser(next?.user ?? null);
      setLoading(false);
    });
    return () => subscription.unsubscribe();
  }, [client]);

  const signUp = async (
    email: string,
    password: string,
    metadata?: { first_name?: string; last_name?: string; company?: string },
  ) => {
    const redirectUrl = `${window.location.origin}/dashboard`;

    const { data, error } = await supabase.auth.signUp({
      email,
      password,
      options: {
        emailRedirectTo: redirectUrl,
        data: metadata,
      },
    });

    if (error) {
      toast({
        variant: "destructive",
        title: "Sign up failed",
        description:
          "Check your details or try signing in to an existing account.",
      });
      return { error };
    }

    if (!data.session) return { error: null, confirmEmail: true };
    toast({
      title: "Account created!",
      description: "Welcome to Zero Graph.",
    });
    return { error: null };
  };

  const signIn = async (email: string, password: string) => {
    const { error } = await supabase.auth.signInWithPassword({
      email,
      password,
    });

    if (error) {
      toast({
        variant: "destructive",
        title: "Sign in failed",
        description:
          "Check your email and password and make sure your email is confirmed.",
      });
      return { error };
    }

    return { error: null };
  };

  const signInWithGoogle = async () => {
    const { error } = await supabase.auth.signInWithOAuth({
      provider: "google",
      options: {
        redirectTo: `${window.location.origin}/dashboard`,
      },
    });

    if (error) {
      toast({
        variant: "destructive",
        title: "Google sign in failed",
        description: "Please try signing in again.",
      });
      return { error };
    }

    return { error: null };
  };

  const signOut = async () => {
    const { error } = await supabase.auth.signOut({ scope: "global" });
    if (error) {
      toast({
        title: "Sign out failed",
        description: "Check your connection and try again.",
        variant: "destructive",
      });
      return false;
    }
    client.clear();
    toast({
      title: "Signed out",
      description: "You've been signed out successfully.",
    });
    return true;
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        session,
        loading,
        recovery,
        signUp,
        signIn,
        signInWithGoogle,
        signOut,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = () => {
  const context = useContext(AuthContext);
  if (context === undefined) {
    throw new Error("useAuth must be used within an AuthProvider");
  }
  return context;
};
