// app/page.tsx
import { redirect } from 'next/navigation';

export default function RootPage() {
  // Instantly redirect the base URL to the dashboard
  redirect('/dashboard');
}