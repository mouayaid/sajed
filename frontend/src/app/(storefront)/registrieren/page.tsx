import { AuthForm } from "@/components/auth/auth-form";
export const metadata = { title: "Registrieren" };
export default function RegisterPage() { return <main className="mx-auto max-w-md px-4 py-12"><h1 className="mb-6 text-3xl font-semibold">Konto erstellen</h1><AuthForm mode="register" /></main>; }
