"use client";

import { useState, type FormEvent } from "react";
import { Dumbbell, Eye, EyeOff } from "lucide-react";
import { useRouter } from "next/navigation";
import { Button, Input } from "@/components/ui";
import { isSupabaseConfigured } from "@/lib/config";
import { getSupabaseClient } from "@/lib/supabase/client";
import { toast } from "@/lib/toast";

export default function LoginPage() {
  const router = useRouter();
  const configured = isSupabaseConfigured();
  const [mode, setMode] = useState<"signin" | "signup">("signin");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [passwordVisible, setPasswordVisible] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!configured) {
      toast.error("Supabase is not configured", "Add the project URL and publishable key to your environment.");
      return;
    }

    setPasswordVisible(false);
    setSubmitting(true);



    try {
      const supabase = getSupabaseClient();
      if (mode === "signup") {
        const { data, error: signUpError } = await supabase.auth.signUp({
          email: email.trim(),
          password,
        });
        if (signUpError) throw signUpError;

        if (data.session) {
          toast.success("Account created", "Signed in to Lift Log.");
          router.replace("/");
          return;
        }
        toast({
          title: "Check your email",
          description: "Confirm your email address before signing in.",
          durationMs: 8000,
        });
        setMode("signin");
      } else {
        const { error: signInError } = await supabase.auth.signInWithPassword({
          email: email.trim(),
          password,
        });
        if (signInError) throw signInError;
        toast.success("Signed in", "Welcome back.");
        router.replace("/");
      }
    } catch (err) {
      const message =
        err instanceof Error ? err.message : "Authentication failed. Check your credentials.";
      toast.error(mode === "signup" ? "Sign-up failed" : "Sign-in failed", message);
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="auth-layout w-full max-w-[22rem]">
      <div className="auth-hero sm:hidden">
        <div className="auth-hero-copy" key={mode}>
          <p className="text-sm font-semibold">Lift Log.</p>
          <h1 className="mt-5 text-2xl font-semibold tracking-tight leading-tight">{mode === "signin" ? "Your next workout starts here." : "Build strength. Track your progress."}</h1>
          <p className="mt-2 text-xs opacity-90">{mode === "signin" ? "Log in and keep moving forward." : "Create your account to get started."}</p>
        </div>
        <Dumbbell aria-hidden="true" className="auth-hero-art" strokeWidth={1} />
      </div>
      <div className="auth-sheet space-y-6 px-4">
      <div key={mode} className="auth-form-content space-y-6">

        {/* Icon + heading */}
        <div className="hidden flex-col items-center gap-4 text-center sm:flex">
          <div className="space-y-1">
            <h1 className="text-2xl font-semibold tracking-tight text-ink">
              Welcome to <span className="text-purple">Lift Log.</span>
            </h1>
          </div>
        </div>

        <div className="text-center sm:hidden"><h2 className="text-xl font-semibold text-ink">{mode === "signin" ? "Login" : "Sign up"}</h2></div>
        {/* Config warning */}
        {!configured && (
          <p
            role="alert"
            className="rounded-xl border border-caution/30 bg-caution/10 px-3.5 py-2.5 text-xs leading-5 text-caution"
          >
            Supabase environment variables are not set. Add{" "}
            <code>NEXT_PUBLIC_SUPABASE_URL</code> and{" "}
            <code>NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY</code> to <code>.env.local</code>.
          </p>
        )}

        {/* Form */}
        <form onSubmit={handleSubmit} className="login-form space-y-3">
          <label className="block space-y-1.5">
            <span className="text-xs font-medium text-purple">Email</span>
            <Input
              type="email"
              name="email"
              autoComplete="email"
              required
              placeholder="m@example.com"
              value={email}
              onChange={(event) => setEmail(event.target.value)}
            />
          </label>

          <div className="space-y-1.5">
            <label htmlFor="password" className="block text-xs font-medium text-muted">
              Password
            </label>
            <div className="relative">
              <Input
                id="password"
                type={passwordVisible ? "text" : "password"}
                name="password"
                autoComplete={mode === "signin" ? "current-password" : "new-password"}
                required
                minLength={6}
                placeholder="••••••••"
                value={password}
                onChange={(event) => setPassword(event.target.value)}
                className="pr-12 [&::-ms-reveal]:hidden"
              />
              <button
                type="button"
                aria-label={passwordVisible ? "Hide password" : "Show password"}
                aria-controls="password"
                onClick={() => setPasswordVisible((visible) => !visible)}
                className="absolute inset-y-0 right-0 flex w-11 items-center justify-center rounded-xl text-muted hover:text-purple focus-visible:outline focus-visible:outline-2 focus-visible:outline-purple"
              >
                <span aria-hidden="true" className="relative size-4">
                  <Eye className={`absolute inset-0 size-4 transition-[opacity,transform] duration-200 motion-reduce:transition-none ${passwordVisible ? "scale-75 opacity-0" : "scale-100 opacity-100"}`} />
                  <EyeOff className={`absolute inset-0 size-4 transition-[opacity,transform] duration-200 motion-reduce:transition-none ${passwordVisible ? "scale-100 opacity-100" : "scale-75 opacity-0"}`} />
                </span>
              </button>
            </div>
          </div>

          <Button
            type="submit"
            disabled={submitting || !configured}
            className="mt-1 w-full disabled:cursor-not-allowed disabled:opacity-60"
          >
            {submitting
              ? mode === "signin"
                ? "Signing in…"
                : "Creating account…"
              : mode === "signin"
                ? "Login"
                : "Create account"}
          </Button>
        </form>

        <p className="text-center text-xs text-muted">
          {mode === "signin" ? "Don't have an account? " : "Already have an account? "}
          <button
            type="button"
            onClick={() => {
              setMode((current) => (current === "signin" ? "signup" : "signin"));
              setPasswordVisible(false);


            }}
            disabled={submitting}
            className="font-medium text-purple transition hover:text-purple/80 hover:underline"
          >
            {mode === "signin" ? "Sign up" : "Sign in"}
          </button>
        </p>

        {/* Terms */}
        <p className="!mt-2 text-center text-[0.7rem] leading-5 text-muted/60">
          By clicking continue, you agree to our{" "}
          <span className="underline underline-offset-2 hover:text-muted cursor-pointer transition">
            Terms of Service
          </span>{" "}
          and{" "}
          <span className="underline underline-offset-2 hover:text-muted cursor-pointer transition">
            Privacy Policy
          </span>
          .
        </p>
      </div>
      </div>
      </div>
  );
}
