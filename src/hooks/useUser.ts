import { authClient } from "@/lib/auth-client";
import { useUserStore } from "@/store/user";

/** The signed-in user (from the shared store) and sign-out. Sign-in and sign-up live in the auth dialog and pages. */
export function useUser() {
  const { user, isLoading } = useUserStore();

  const signOut = async () => {
    try {
      await authClient.signOut();
    } catch (error) {
      console.error("Sign out error:", error);
    }
  };

  return { user, isLoading, isAuthenticated: !!user, signOut };
}
