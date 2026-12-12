import { beforeEach, describe, expect, it } from "vitest";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { AuthProvider, friendlyAuthError } from "@/context/AuthContext";
import { LoginPage } from "./AuthPages";
import { AppLayout } from "@/components/layout/AppLayout";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { ThemeProvider } from "@/context/ThemeContext";
import { ToastProvider } from "@/context/ToastContext";

function wrap(initial: string) {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <ThemeProvider><ToastProvider><QueryClientProvider client={qc}><AuthProvider>
      <MemoryRouter initialEntries={[initial]}>
        <Routes>
          <Route path="/login" element={<LoginPage />} />
          <Route element={<AppLayout />}><Route path="/dashboard" element={<p>secret dashboard</p>} /></Route>
        </Routes>
      </MemoryRouter>
    </AuthProvider></QueryClientProvider></ToastProvider></ThemeProvider>,
  );
}

describe("authentication flow (demo mode, no Supabase configured)", () => {
  beforeEach(() => localStorage.clear());

  it("redirects unauthenticated visitors from a protected route to /login", async () => {
    wrap("/dashboard");
    expect(await screen.findByRole("heading", { name: "Welcome back" })).toBeInTheDocument();
    expect(screen.queryByText("secret dashboard")).not.toBeInTheDocument();
  });

  it("validates the login form before submitting", async () => {
    wrap("/login");
    fireEvent.click(await screen.findByRole("button", { name: "Sign in" }));
    expect(await screen.findByText("Enter a valid email")).toBeInTheDocument();
    expect(screen.getByText("Enter your password")).toBeInTheDocument();
  });

  it("signs in and then redirects away from /login", async () => {
    wrap("/login");
    fireEvent.change(await screen.findByLabelText("Email"), { target: { value: "a@b.co" } });
    fireEvent.change(screen.getByLabelText("Password"), { target: { value: "pw" } });
    fireEvent.click(screen.getByRole("button", { name: "Sign in" }));
    await waitFor(() => expect(screen.queryByRole("heading", { name: "Welcome back" })).not.toBeInTheDocument());
  });
});

describe("friendlyAuthError", () => {
  it("maps known Supabase errors to readable messages", () => {
    expect(friendlyAuthError("Invalid login credentials")).toMatch(/don't match/);
    expect(friendlyAuthError("User already registered")).toMatch(/already exists/);
    expect(friendlyAuthError("Failed to fetch")).toMatch(/connection/);
    expect(friendlyAuthError("something odd")).toMatch(/try again/);
  });
});
