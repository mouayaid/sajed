import { AuthForm } from "@/components/auth/auth-form";
export const metadata = { title: "Anmelden" };
export default function LoginPage() { return <main className="mx-auto max-w-md px-4 py-12"><h1 className="mb-6 text-3xl font-semibold">Anmelden</h1><AuthForm mode="login" /></main>; }
