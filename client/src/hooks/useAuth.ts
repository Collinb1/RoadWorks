import { useQuery } from "@tanstack/react-query";

export function useAuth() {
  // Temporarily return mock user for development
  const mockUser = {
    id: 'test-user',
    email: 'test@example.com',
    firstName: 'Test',
    lastName: 'User'
  };

  return {
    user: mockUser,
    isLoading: false,
    isAuthenticated: true,
  };
}
