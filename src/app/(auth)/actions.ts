"use server";

import { redirect } from "next/navigation";
import { z } from "zod";
import { getNeonAuth } from "@/lib/neon/auth";

const authSchema = z.object({
  email: z.string().email("Email tidak valid."),
  password: z.string().min(8, "Password minimal 8 karakter."),
});

function getAuthPayload(formData: FormData) {
  return authSchema.parse({
    email: formData.get("email"),
    password: formData.get("password"),
  });
}

export async function signInAction(formData: FormData) {
  const payload = getAuthPayload(formData);
  const { error } = await getNeonAuth().signIn.email(payload);

  if (error) {
    redirect(`/signin?error=${encodeURIComponent(error.message ?? "Login gagal")}`);
  }

  redirect("/calendar");
}

export async function signUpAction(formData: FormData) {
  const payload = getAuthPayload(formData);
  const { data, error } = await getNeonAuth().signUp.email({
    ...payload,
    name: payload.email,
    callbackURL: "/onboarding",
  });

  if (error) {
    redirect(`/signup?error=${encodeURIComponent(error.message ?? "Pendaftaran gagal")}`);
  }

  if (!data?.token) {
    redirect(`/check-email?email=${encodeURIComponent(payload.email)}`);
  }

  redirect("/onboarding");
}

export async function signOutAction() {
  await getNeonAuth().signOut();
  redirect("/signin");
}

export async function verifyEmailAction(formData: FormData) {
  const email = z.email().parse(formData.get("email"));
  const otp = z.string().regex(/^\d{6}$/).parse(formData.get("otp"));
  const { error } = await getNeonAuth().emailOtp.verifyEmail({ email, otp });
  if (error) redirect(`/check-email?email=${encodeURIComponent(email)}&error=1`);
  redirect("/signin");
}

export async function resendVerificationAction(formData: FormData) {
  const email = z.email().parse(formData.get("email"));
  const { error } = await getNeonAuth().emailOtp.sendVerificationOtp({
    email, type: "email-verification",
  });
  redirect(`/check-email?email=${encodeURIComponent(email)}&${error ? "error=1" : "sent=1"}`);
}

export async function requestPasswordReset(formData: FormData) {
  const email = z.email().parse(formData.get("email"));
  const origin = process.env.LEDGER_APP_ORIGIN ?? "http://localhost:3000";
  const { error } = await getNeonAuth().requestPasswordReset({
    email,
    redirectTo: new URL("/reset-password", origin).href,
  });
  redirect(error ? "/reset-password?error=1" : "/reset-password?sent=1");
}

export async function resetPassword(formData: FormData) {
  const { token, newPassword } = z.object({
    token: z.string().min(1).max(512),
    newPassword: z.string().min(8).max(128),
  }).parse({ token: formData.get("token"), newPassword: formData.get("password") });
  const { error } = await getNeonAuth().resetPassword({ token, newPassword });
  redirect(error ? "/reset-password?error=1" : "/signin");
}
