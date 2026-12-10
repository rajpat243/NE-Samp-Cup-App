import Image from "next/image";
import { LoginForm } from "./LoginForm";
import { BapsFooter } from "@/components/BapsFooter";
import { ThemeToggle } from "@/components/ThemeToggle";

export default function LoginPage() {
  return (
    <div className="relative flex min-h-dvh flex-col">
      {/* Floats in the corner so it doesn't push the form down on phones. */}
      <div className="absolute top-[max(env(safe-area-inset-top),1rem)] right-4 sm:right-6">
        <ThemeToggle />
      </div>
      <main className="mx-auto flex w-full max-w-sm flex-1 flex-col items-center justify-center px-4 pt-[max(env(safe-area-inset-top),1.5rem)] sm:justify-start sm:pt-16">
        <Image
          src="/brand/samp-cup-badge.png"
          alt="Samp Cup 2027, Kishore Mandal New England"
          width={320}
          height={320}
          priority
          className="h-[clamp(8rem,22dvh,12rem)] w-auto sm:h-52"
        />
        <h1 className="wordmark mt-3 text-4xl">SAMP CUP</h1>
        <p className="mt-1 text-muted">Sign in with your BKMS ID</p>
        <LoginForm />
      </main>
      <BapsFooter />
    </div>
  );
}
