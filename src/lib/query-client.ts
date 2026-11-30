import { QueryClient } from "@tanstack/react-query";

export const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 30_000,
      gcTime: 30 * 60_000,
      refetchOnWindowFocus: false,
      retry: 1,
    },
  },
});

export const queryKeys = {
  workouts: (userId: string) => ["workouts", userId] as const,
  workout: (userId: string, id: string) => ["workout", userId, id] as const,
  measurements: (userId: string) => ["measurements", userId] as const,
};
