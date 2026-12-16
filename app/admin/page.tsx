import AdminDashboard from "./AdminDashboard";

/** Behind the login (proxy.ts); every API it calls checks the session again. */
export default function AdminPage() {
  return <AdminDashboard />;
}
