
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";

interface User {
  id: string;
  isAuthenticated: boolean;
}

interface LoginCredentials {
  password: string;
}

export function useAuth() {
  const queryClient = useQueryClient();

  // Get stored token
  const getToken = () => localStorage.getItem('authToken');
  const setToken = (token: string) => localStorage.setItem('authToken', token);
  const removeToken = () => localStorage.removeItem('authToken');

  const { data: user, isLoading, error } = useQuery({
    queryKey: ['/api/auth/status'],
    queryFn: async () => {
      // Check if we have a valid authentication token
      const token = getToken();
      if (token === 'authenticated') {
        return { id: 'user', isAuthenticated: true };
      }
      return null;
    },
    retry: false,
    staleTime: 5 * 60 * 1000, // 5 minutes
  });

  const loginMutation = useMutation({
    mutationFn: async (credentials: LoginCredentials) => {
      console.log('Login attempt with password:', credentials.password);
      // Check if password matches our hardcoded password
      if (credentials.password === 'Ivy250913#') {
        console.log('Password correct, logging in...');
        return { success: true, user: { id: 'user', isAuthenticated: true } };
      } else {
        console.log('Password incorrect');
        throw new Error('Onjuist wachtwoord');
      }
    },
    onSuccess: (data) => {
      console.log('Login successful, setting token...');
      // Set authentication token
      setToken('authenticated');
      queryClient.setQueryData(['/api/auth/status'], data.user);
      queryClient.invalidateQueries({ queryKey: ['/api/auth/status'] });
    },
  });

  const logout = () => {
    removeToken();
    queryClient.setQueryData(['/api/auth/status'], null);
    queryClient.clear();
    window.location.reload();
  };

  return {
    user: user as User | null,
    isLoading,
    isAuthenticated: !!user,
    login: loginMutation.mutate,
    logout,
    isLoginLoading: loginMutation.isPending,
    loginError: loginMutation.error?.message,
  };
}
