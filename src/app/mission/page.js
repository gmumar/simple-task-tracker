import { redirect } from 'next/navigation';

// The L6 overview now lives on Stats, under the status counts.
export default function Moved() {
  redirect('/stats');
}
