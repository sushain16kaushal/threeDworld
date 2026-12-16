import LoginForm from "./LoginForm";

export const metadata = { title: "Admin login" };

export default function LoginPage() {
  return (
    <main className="relative grid flex-1 place-items-center px-4 py-16">
      <div
        aria-hidden
        className="pointer-events-none absolute inset-0 bg-[radial-gradient(50%_50%_at_50%_30%,rgb(91_80_255/0.25),transparent_70%)]"
      />
      <LoginForm />
    </main>
  );
}
