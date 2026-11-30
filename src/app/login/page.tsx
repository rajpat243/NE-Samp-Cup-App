import Image from "next/image";
import { LoginForm } from "./LoginForm";
import { BapsFooter } from "@/components/BapsFooter";
import { ThemeToggle } from "@/components/ThemeToggle";

export const metadata = { title: "Sign in · NE Samp Cup" };

export default function LoginPage() {
  return (
    <div className="flex min-h-dvh flex-col">
      <div className="flex justify-end px-4 pt-[max(env(safe-area-inset-top),1rem)] sm:px-6">
        <ThemeToggle />
      </div>
      <main className="mx-auto flex w-full max-w-sm flex-1 flex-col items-center px-4 pt-2">
        <Image
          src="/brand/samp-cup-badge.png"
          alt="Samp Cup 2027, Kishore Mandal New England"
          width={320}
          height={320}
          priority
          className="h-44 w-44 sm:h-52 sm:w-52"
        />
        <h1 className="wordmark mt-4 text-4xl">SAMP CUP</h1>
        <p className="mt-2 text-muted">Sign in with your BKMS ID</p>
        <LoginForm />
      </main>
      <BapsFooter />
    </div>
  );
}
